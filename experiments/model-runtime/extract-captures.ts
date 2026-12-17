import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { configuredModel } from "../../src/ai/provider";
import { extractClaimProposals } from "../../src/ai/extraction";
import { verifiesCapture, type Capture } from "../../src/acquisition";
import { catalog } from "../public-sources/catalog";

const directory = process.argv[2] ?? "data/captures/public-Yojwhu";
const files = (await readdir(directory)).filter(name => name.endsWith(".json") && /^[a-f0-9]{64}$/.test(name.slice(0, -5))).sort();
const { model, modelId } = configuredModel();
const sourceLabels = new Map(catalog.map(source => [source.url, source]));
const results: Array<Record<string, unknown>> = [];

// Sequential model requests: avoid overwhelming the shared gateway.
for (const file of files) {
  const capture: Capture = JSON.parse(await readFile(join(directory, file), "utf8"));
  if (!verifiesCapture(capture)) throw new Error("Invalid capture: " + file);
  const source = sourceLabels.get(capture.version.origin);
  if (!source) throw new Error("Source is not in the approved experiment catalog: " + file);
  const started = performance.now();
  try {
    const result = await extractClaimProposals({
      model, source: capture.version, subjectId: "opportunity:" + capture.version.sourceId,
    });
    results.push({
      source: source.title, url: source.url, status: "extracted",
      elapsedMs: Math.round(performance.now() - started),
      sourceCharacters: result.sourceCharacters, textCoverage: result.textCoverage,
      proposals: result.proposals.length,
      quoteAttached: result.proposals.filter(p => p.grounding === "quote-attached").length,
      unanchored: result.proposals.filter(p => p.grounding === "unanchored").length,
      exactEvidenceSpans: result.proposals.flatMap(p => p.evidence).length,
      claimProposals: result.proposals,
    });
  } catch (error) {
    results.push({
      source: source.title, url: source.url, status: "failed",
      elapsedMs: Math.round(performance.now() - started),
      error: error instanceof Error ? error.name + ": " + error.message.slice(0, 240) : "Unknown error",
    });
  }
}
const summary = {
  mode: "live LLM extraction over fixed public-source snapshots; not an accuracy benchmark",
  model: modelId, directory,
  sources: results.map(({ claimProposals: _claims, ...rest }) => rest),
  totals: {
    sources: results.length,
    succeeded: results.filter(r => r.status === "extracted").length,
    failed: results.filter(r => r.status === "failed").length,
    proposals: results.reduce((n, r) => n + (typeof r.proposals === "number" ? r.proposals : 0), 0),
    quoteAttached: results.reduce((n, r) => n + (typeof r.quoteAttached === "number" ? r.quoteAttached : 0), 0),
    unanchored: results.reduce((n, r) => n + (typeof r.unanchored === "number" ? r.unanchored : 0), 0),
  },
};
await writeFile(join(directory, "model-extraction.json"), JSON.stringify({ summary, results }, null, 2), { mode: 0o600 });
console.log(JSON.stringify(summary, null, 2));
if (summary.totals.succeeded === 0) process.exitCode = 1;
