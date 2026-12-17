import { createApp } from "./app";
import { exaSearchProviderFromEnv } from "../search/exa-provider";
import { exaContentProviderFromEnv } from "../search/exa-content-provider";
import { configuredModel } from "../ai/provider";
import { assessCandidate, type CandidateAnalyzer } from "../ai/comparison";
import { proposeIntent } from "../ai/requirements";
import { planSearchQueries } from "../ai/search-planning";
import type { IntentProposal } from "../requirements";
import type { SearchPlanner } from "./search-discovery";
import { extractClaimProposals } from "../ai/extraction";
import { FileSourceStore } from "./source-store";
import type { SourceAnalyzer } from "./source-analysis";

const searchProvider = process.env.EXA_API_KEY?.trim()
  ? exaSearchProviderFromEnv()
  : undefined;
const contentProvider = process.env.EXA_API_KEY?.trim()
  ? exaContentProviderFromEnv()
  : undefined;
const sourceStore = new FileSourceStore();

let candidateAnalyzer: CandidateAnalyzer | undefined;
let sourceAnalyzer: SourceAnalyzer | undefined;
let intentAnalyzer: ((text: string, signal?: AbortSignal) => Promise<IntentProposal>) | undefined;
let searchPlanner: SearchPlanner | undefined;
try {
  const { model } = configuredModel();
  candidateAnalyzer = (source, requirements, signal) => assessCandidate(model, source, requirements, signal);
  intentAnalyzer = (text, signal) => proposeIntent(model, text, signal);
  if (process.env.CAMPUS_LUMEN_SEARCH_PLANNER === "1")
    searchPlanner = (input, signal) => planSearchQueries(model, input, signal);
  sourceAnalyzer = (source, subjectId, signal) =>
    extractClaimProposals({ model, source, subjectId, ...(signal ? { signal } : {}) });
} catch {
  // The API remains available for health checks and search without a model configured.
}

const app = createApp({
  ...(searchProvider ? { searchProvider } : {}),
  ...(searchPlanner ? { searchPlanner } : {}),
  ...(contentProvider ? { contentProvider } : {}),
  sourceStore,
  comparisonSources: sourceStore,
  ...(candidateAnalyzer ? { candidateAnalyzer } : {}),
  ...(process.env.CAMPUS_LUMEN_PUBLIC_SNAPSHOTS ? { localSources: new FileSourceStore(process.env.CAMPUS_LUMEN_PUBLIC_SNAPSHOTS) } : {}),
  ...(sourceAnalyzer ? { sourceAnalyzer } : {}),
  ...(intentAnalyzer ? { intentAnalyzer } : {}),
});
const port = Number(process.env.PORT ?? 3001);
const hostname = process.env.HOST ?? "127.0.0.1";

Bun.serve({
  hostname,
  port,
  // Selected-source acquisition (20s) and model extraction (30s) can run consecutively.
  idleTimeout: 65,
  fetch: app.fetch,
});

console.info("Campus Lumen API listening on " + hostname + ":" + port);
console.info("Search provider: " + (searchProvider?.name ?? "not configured"));
console.info("Search planner: " + (searchPlanner ? "enabled" : "direct-query fallback (opt in with CAMPUS_LUMEN_SEARCH_PLANNER=1)"));
console.info("Content provider: " + (contentProvider?.name ?? "not configured"));
console.info("Model provider: " + (sourceAnalyzer ? "configured" : "not configured"));
