import { createApp } from "./app";
import { exaSearchProviderFromEnv } from "../search/exa-provider";
import { exaContentProviderFromEnv } from "../search/exa-content-provider";
import { configuredModel } from "../ai/provider";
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

let sourceAnalyzer: SourceAnalyzer | undefined;
try {
  const { model } = configuredModel();
  sourceAnalyzer = (source, subjectId, signal) =>
    extractClaimProposals({ model, source, subjectId, ...(signal ? { signal } : {}) });
} catch {
  // The API remains available for health checks and search without a model configured.
}

const app = createApp({
  ...(searchProvider ? { searchProvider } : {}),
  ...(contentProvider ? { contentProvider } : {}),
  sourceStore,
  ...(process.env.CAMPUS_LUMEN_PUBLIC_SNAPSHOTS ? { localSources: new FileSourceStore(process.env.CAMPUS_LUMEN_PUBLIC_SNAPSHOTS) } : {}),
  ...(sourceAnalyzer ? { sourceAnalyzer } : {}),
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
console.info("Content provider: " + (contentProvider?.name ?? "not configured"));
console.info("Model provider: " + (sourceAnalyzer ? "configured" : "not configured"));
