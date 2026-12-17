import { createHash } from "node:crypto";
import { load } from "cheerio";
import { SourceVersion, type Evidence } from "./domain";

export interface PublicSource {
  url: string;
  title: string;
  kind: string;
}
export interface Capture {
  source: PublicSource;
  version: SourceVersion;
  contentHash: string;
  captureMethod?: "direct-http" | "provider-extracted";
}
export type FetchPage = (url: string, init: RequestInit) => Promise<Response>;
const digest = (s: string) => createHash("sha256").update(s).digest("hex");
const MAX_BYTES = 2 * 1024 * 1024;
const clean = (s: string) => s.replace(/\s+/gu, " ").trim();

/** Build a deterministic public SourceVersion from provider-extracted text.
 * The text is the provider's normalized extraction, not raw HTML or an immutable archive.
 * Provider-reported publication dates should remain separate until independently verified.
 */
export function createSourceVersionFromText(
  source: PublicSource,
  rawContent: string,
  options: {
    acquiredAt?: string;
    publishedAt?: string | null;
    captureMethod?: "direct-http" | "provider-extracted";
  } = {},
): Capture {
  const url = new URL(source.url);
  if (url.protocol !== "https:" || url.username || url.password || url.port)
    throw new Error("Source URL must be public HTTPS");
  url.hash = "";
  const origin = url.href;
  const content = rawContent.replace(/\r\n?/gu, "\n").trim();
  if (!content) throw new Error("Source text is empty");
  const contentHash = digest(content);
  const sourceId = digest(origin);
  const version = SourceVersion.parse({
    id: digest(sourceId + ":" + contentHash), sourceId, scope: { kind: "public" },
    origin, acquiredAt: options.acquiredAt ?? new Date().toISOString(),
    publishedAt: options.publishedAt ?? null, content,
  });
  return {
    source: { ...source, url: origin }, version, contentHash,
    captureMethod: options.captureMethod ?? "provider-extracted",
  };
}

/** Normalized text is the evidence coordinate space; not raw HTML offsets. */
export function extractText(html: string): string {
  const $ = load(html);
  $("script, style, noscript, template, svg, nav, footer, header, aside, [hidden], [aria-hidden='true']").remove();
  const blocks: string[] = [];
  const selector = "h1,h2,h3,h4,h5,h6,p,li,td,th,blockquote";
  $(selector).each((_, el) => {
    if ($(el).find(selector).length) return;
    const value = clean($(el).text());
    if (value) blocks.push(value);
  });
  const unique = [...new Set(blocks)];
  return unique.join("\n");
}

/** Local/operator-configured public source experiment, NOT an arbitrary-URL server endpoint.
 * Reject redirects and non-HTTPS requests. URLs must be selected by the caller's trusted catalog.
 * Before exposing this over HTTP, add network egress/SSRF policy and access control.
 */
export async function capturePublicSource(
  source: PublicSource,
  allowedUrls: ReadonlySet<string>,
  fetchPage: FetchPage = (url, init) => fetch(url, init),
): Promise<Capture> {
  const url = new URL(source.url);
  if (url.protocol !== "https:" || url.username || url.password || url.port ||
      url.hash || !allowedUrls.has(url.href)) throw new Error("Source URL is not in the trusted HTTPS catalog");
  const response = await fetchPage(url.href, {
    redirect: "manual",
    signal: AbortSignal.timeout(20_000),
    headers: { Accept: "text/html, text/plain", "User-Agent": "CampusLumen/0.0.1 (public source pilot)" },
  });
  if (!response.ok || response.redirected) {
    await response.body?.cancel();
    throw new Error("Source HTTP " + response.status);
  }
  const contentType = response.headers.get("content-type") ?? "";
  if (!/^(text\/html|text\/plain)(?:;|$)/i.test(contentType) ||
      (/charset=/i.test(contentType) && !/charset\s*=\s*["']?utf-8\b/i.test(contentType))) {
    await response.body?.cancel();
    throw new Error("Unsupported content type or encoding");
  }
  if (Number(response.headers.get("content-length")) > MAX_BYTES) {
    await response.body?.cancel();
    throw new Error("Source too large");
  }
  const reader = response.body?.getReader();
  if (!reader) throw new Error("No source body");
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let bytes = 0, raw = "";
  try {
    while (true) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.byteLength;
      if (bytes > MAX_BYTES) throw new Error("Source too large");
      raw += decoder.decode(chunk.value, { stream: true });
    }
    raw += decoder.decode();
  } catch (error) {
    await reader.cancel().catch(() => {});
    throw error;
  } finally { reader.releaseLock(); }
  const content = contentType.toLowerCase().startsWith("text/html")
    ? extractText(raw) : raw.split(/\r?\n/u).map(clean).filter(Boolean).join("\n");
  if (content.length < 80) throw new Error("Insufficient extractable text; may require a browser");
  return createSourceVersionFromText(source, content, { captureMethod: "direct-http" });
}

/** Content integrity check for a locally captured replay record.
 * Hashes detect inconsistent/corrupted records, not origin authenticity.
 */
export function verifiesCapture(capture: Capture): boolean {
  const parsed = SourceVersion.safeParse(capture.version);
  if (!parsed.success || parsed.data.scope.kind !== "public") return false;
  const version = parsed.data;
  const contentHash = digest(version.content);
  const sourceId = digest(version.origin);
  return capture.source.url === version.origin &&
    capture.contentHash === contentHash && version.sourceId === sourceId &&
    version.id === digest(sourceId + ":" + contentHash);
}

export interface SearchHit {
  source: PublicSource;
  sourceVersionId: string;
  matchedTerms: string[];
  evidence: Evidence[];
}
/** Literal evidence retrieval baseline only. No eligibility, entailment or ranking claims. */
/** @deprecated Diagnostic-only lexical baseline; use a mature SearchProvider for product discovery. */
export function findEvidence(captures: readonly Capture[], terms: readonly string[]): SearchHit[] {
  const queries = [...new Set(terms.map(s => s.trim()).filter(Boolean))].slice(0, 20);
  const hits: SearchHit[] = [];
  for (const capture of captures) {
    const { version } = capture;
    const evidence: Evidence[] = [];
    const matchedTerms: string[] = [];
    for (const term of queries) {
      const expression = new RegExp(term.replace(/[.*+?^$${}()|[\]\\]/g, "\\$&"), "iu");
      const match = expression.exec(version.content);
      if (!match) continue;
      matchedTerms.push(term);
      const lineStart = version.content.lastIndexOf("\n", match.index - 1) + 1;
      const nextBreak = version.content.indexOf("\n", match.index + match[0].length);
      const lineEnd = nextBreak === -1 ? version.content.length : nextBreak;
      const start = Math.max(lineStart, match.index - 65);
      const end = Math.min(lineEnd, match.index + match[0].length + 65);
      if (!evidence.some(e => e.start === start && e.end === end)) {
        evidence.push({ sourceVersionId: version.id, start, end, quote: version.content.slice(start, end) });
      }
    }
    if (matchedTerms.length) hits.push({ source: capture.source, sourceVersionId: version.id, matchedTerms, evidence });
  }
  return hits.sort((a, b) => b.matchedTerms.length - a.matchedTerms.length);
}
