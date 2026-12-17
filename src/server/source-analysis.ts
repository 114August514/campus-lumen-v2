import { z } from "zod";
import { createSourceVersionFromText, type PublicSource, type Capture, verifiesCapture } from "../acquisition";
import { verifiesEvidence, type SourceVersion } from "../domain";
import type { ExtractionResult } from "../ai/extraction";
import type { ContentProvider } from "../search/content-types";
import type { SourceStore } from "./source-store";

const httpsUrl = z.string().url().refine(value => {
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password;
}, "Only HTTPS source URLs are supported");

export const SourceAnalyzeRequestSchema = z.object({
  url: httpsUrl,
  title: z.string().trim().min(1).max(200),
  kind: z.string().trim().min(1).max(64).default("unknown"),
}).strict();

export type SourceAnalyzeRequest = z.input<typeof SourceAnalyzeRequestSchema>;
export type SourceAnalyzer = (
  source: SourceVersion,
  subjectId: string,
  signal?: AbortSignal,
) => Promise<ExtractionResult>;

export type SourceAnalysisResponse = {
  source: {
    sourceVersionId: string;
    sourceId: string;
    title: string;
    url: string;
    contentCharacters: number;
    acquiredAt: string;
    reportedPublishedAt: string | null;
    captureMethod: "provider-extracted" | "direct-http" | "unknown";
    stored: boolean;
  };
  extraction: ExtractionResult;
};

export class SourceTextUnavailableError extends Error {}
export class SourceSnapshotPersistenceError extends Error {}
export class SourceClaimExtractionError extends Error {}

export async function analyzeSelectedSource(input: {
  request: SourceAnalyzeRequest;
  contentProvider: ContentProvider;
  sourceStore: SourceStore;
  sourceAnalyzer: SourceAnalyzer;
  signal?: AbortSignal;
}): Promise<SourceAnalysisResponse> {
  const request = SourceAnalyzeRequestSchema.parse(input.request);
  let content;
  try {
    content = await input.contentProvider.getContents({
      urls: [request.url],
      ...(input.signal ? { signal: input.signal } : {}),
    });
  } catch {
    throw new SourceTextUnavailableError("Selected source text could not be retrieved");
  }
  const requested = new URL(request.url);
  requested.hash = "";
  const document = content.documents.find(item => {
    try {
      const returned = new URL(item.url);
      returned.hash = "";
      return returned.href === requested.href;
    } catch { return false; }
  });
  if (!document?.text) {
    throw new SourceTextUnavailableError("Selected source text was not returned");
  }

  const source: PublicSource = {
    url: document.url,
    title: document.title?.trim() || request.title,
    kind: request.kind,
  };
  const capture = createSourceVersionFromText(source, document.text);
  let stored: { created: boolean };
  try {
    stored = await input.sourceStore.save(capture);
  } catch {
    throw new SourceSnapshotPersistenceError("Source snapshot could not be stored");
  }

  return analyzeStoredCapture(capture, input.sourceAnalyzer, input.signal, stored.created, document.reportedPublishedAt);
}

/** Only an integrity-checked public snapshot may be sent to the configured model. */
export async function analyzeStoredCapture(
  capture: Capture, analyzer: SourceAnalyzer, signal?: AbortSignal,
  created = false, reportedPublishedAt: string | null = null,
): Promise<SourceAnalysisResponse> {
  if (!verifiesCapture(capture)) throw new SourceTextUnavailableError("Invalid source snapshot");
  const subjectId = "source:" + capture.version.sourceId;
  let extraction: ExtractionResult;
  try {
    extraction = await analyzer(capture.version, subjectId, signal);
    if (extraction.sourceVersionId !== capture.version.id ||
        extraction.proposals.some(p => p.evidence.some(e => !verifiesEvidence(e, capture.version)) ||
          (p.grounding === "quote-attached") !== (p.evidence.length > 0))) {
      throw new Error("Invalid evidence binding");
    }
  } catch {
    throw new SourceClaimExtractionError("Claim extraction failed");
  }
  return {
    source: {
      sourceVersionId: capture.version.id,
      sourceId: capture.version.sourceId,
      title: capture.source.title,
      url: capture.source.url,
      contentCharacters: capture.version.content.length,
      acquiredAt: capture.version.acquiredAt,
      reportedPublishedAt,
      captureMethod: capture.captureMethod ?? "unknown",
      stored: created,
    },
    extraction,
  };
}
