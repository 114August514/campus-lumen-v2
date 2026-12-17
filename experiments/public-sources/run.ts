import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { basename, join } from "node:path";
import { capturePublicSource, findEvidence, verifiesCapture, type Capture } from "../../src/acquisition";
import { verifiesEvidence } from "../../src/domain";
import { catalog, probes } from "./catalog";

const allowed = new Set(catalog.map(s => new URL(s.url).href));
const base = "data/captures";
const args = process.argv.slice(2).filter(s => s !== "--");
const replay = args[0] === "--replay";
const started = performance.now();
const captures: Capture[] = [];
let directory: string;
let acquisition: unknown[];
if (replay) {
  const name = args[1] ?? "";
  if (!/^public-[A-Za-z0-9]+$/.test(name) || basename(name) !== name) {
    throw new Error("Pass the local capture directory name, e.g. --replay public-ABC123");
  }
  directory = join(base, name);
  acquisition = [];
  for (const file of (await readdir(directory)).filter(f => /^[a-f0-9]{64}\.json$/.test(f))) {
    const capture: Capture = JSON.parse(await readFile(join(directory, file), "utf8"));
    if (!capture?.source || !capture?.version ||
        !allowed.has(capture.source.url) || !verifiesCapture(capture) ||
        file !== capture.version.id + ".json") throw new Error("Invalid replay record: " + file);
    // The catalog, not the locally editable capture metadata, owns the source label.
    capture.source = catalog.find(s => s.url === capture.version.origin)!;
    captures.push(capture);
    acquisition.push({ source: capture.source.title, url: capture.source.url, status: "replayed",
      characters: capture.version.content.length, hash: capture.contentHash });
  }
} else {
  await mkdir(base, { recursive: true, mode: 0o700 });
  directory = await mkdtemp(join(base, "public-"));
  const results = await Promise.allSettled(catalog.map(async source => {
    const t = performance.now();
    const capture = await capturePublicSource(source, allowed);
    await writeFile(join(directory, capture.version.id + ".json"), JSON.stringify(capture), { mode: 0o600, flag: "wx" });
    return { capture, elapsedMs: Math.round(performance.now() - t) };
  }));
  acquisition = results.map((result, index) => {
    const source = catalog[index]!;
    if (result.status === "rejected") return { source: source.title, url: source.url, status: "failed", error: String(result.reason) };
    const { capture, elapsedMs } = result.value;
    captures.push(capture);
    return { source: source.title, url: source.url, status: "captured", characters: capture.version.content.length, hash: capture.contentHash, elapsedMs };
  });
}
const custom = replay ? args.slice(2) : args;
const tasks = custom.length ? [{ name: "custom", terms: custom }] : probes;
// Make tie ordering stable between live and replay even if file enumeration differs.
captures.sort((a,b) => a.version.origin.localeCompare(b.version.origin));
const retrieval = tasks.map(task => {
  const hits = findEvidence(captures, task.terms);
  return { ...task, hits: hits.map(hit => ({
    title: hit.source.title, kind: hit.source.kind, url: hit.source.url,
    matchedTerms: hit.matchedTerms,
    evidence: hit.evidence.map(e => ({
      start: e.start, end: e.end,
      verified: verifiesEvidence(e, captures.find(c => c.version.id === e.sourceVersionId)!.version),
    })),
  })) };
});
const report = { mode: replay ? "offline lexical replay; not a benchmark or eligibility verdict" : "live public source lexical probe; not a benchmark or eligibility verdict",
  directory, elapsedMs: Math.round(performance.now() - started), acquisition, retrieval };
if (!replay) await writeFile(join(directory, "report.json"), JSON.stringify(report, null, 2), { mode: 0o600 });
console.log(JSON.stringify(report, null, 2));
if (!captures.length) process.exitCode = 1;
