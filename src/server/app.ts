import { Hono } from "hono";
import { ComparisonRequest } from "../comparison";
import { candidateSource, compareSnapshot } from "./comparison";
import type { CandidateAnalyzer } from "../ai/comparison";
import { IntentRequest, IntentProposal } from "../requirements";
import type { IntentProposal as IntentProposalValue } from "../requirements";
import { verifiesCapture } from "../acquisition";
import { SearchRequestSchema, type SearchProvider } from "../search/types";
import type { ContentProvider } from "../search/content-types";
import { discoverPublicSources, SearchDiscoveryRequestSchema, type SearchPlanner } from "./search-discovery";
import { analyzeSelectedSources, SourceAnalysisBatchRequestSchema } from "./source-analysis-batch";
import type { FileSourceStore, SourceStore } from "./source-store";
import {
  analyzeSelectedSource,
  analyzeStoredCapture,
  SourceAnalyzeRequestSchema,
  SourceClaimExtractionError,
  SourceSnapshotPersistenceError,
  SourceTextUnavailableError,
  type SourceAnalyzer,
} from "./source-analysis";

export type AppDependencies = {
  searchProvider?: SearchProvider;
  searchPlanner?: SearchPlanner;
  contentProvider?: ContentProvider;
  sourceStore?: SourceStore;
  comparisonSources?: Pick<FileSourceStore, "list" | "get">;
  candidateAnalyzer?: CandidateAnalyzer;
  localSources?: Pick<FileSourceStore, "list" | "get">;
  sourceAnalyzer?: SourceAnalyzer;
  intentAnalyzer?: (text: string, signal?: AbortSignal) => Promise<IntentProposalValue>;
};

export function createApp(dependencies: AppDependencies = {}) {
  const app = new Hono();

  app.get("/api/health", (context) => context.json({
    status: "ok" as const,
    searchProvider: dependencies.searchProvider?.name ?? null,
    searchPlannerConfigured: Boolean(dependencies.searchPlanner),
    contentProvider: dependencies.contentProvider?.name ?? null,
    modelConfigured: Boolean(dependencies.sourceAnalyzer),
    sourceStoreConfigured: Boolean(dependencies.sourceStore),
  }));

  app.get("/api/comparison/sources", async context => {
    try {
      const captures = [
        ...(await dependencies.localSources?.list() ?? []),
        ...(await dependencies.comparisonSources?.list() ?? []),
      ];
      const sources = [...new Map(captures.filter(verifiesCapture).map(c => [c.version.id, candidateSource(c)])).values()];
      return context.json({ sources });
    } catch { return context.json({ error: "Comparison sources unavailable" }, 500); }
  });

  app.post("/api/comparison/assess", async context => {
    const parsed = ComparisonRequest.safeParse(await context.req.json().catch(() => null));
    if (!parsed.success) return context.json({ error: "Invalid comparison request" }, 400);
    if (!dependencies.candidateAnalyzer) return context.json({ error: "Model provider is not configured" }, 503);
    try {
      const capture = await dependencies.localSources?.get(parsed.data.versionId) ??
        await dependencies.comparisonSources?.get(parsed.data.versionId);
      if (!capture || !verifiesCapture(capture) || capture.version.id !== parsed.data.versionId)
        return context.json({ error: "Public source snapshot not found" }, 404);
      return context.json(await compareSnapshot(capture, parsed.data, dependencies.candidateAnalyzer, context.req.raw.signal));
    } catch { return context.json({ error: "Candidate assessment failed" }, 502); }
  });

  app.post("/api/requirements/propose", async context => {
    const body: unknown = await context.req.json().catch(() => null);
    const parsed = IntentRequest.safeParse(body);
    if (!parsed.success) return context.json({ error: "Invalid intent request" }, 400);
    if (!dependencies.intentAnalyzer) return context.json({ error: "Model provider is not configured" }, 503);
    try {
      const proposal = IntentProposal.parse(await dependencies.intentAnalyzer(parsed.data.text, context.req.raw.signal));
      // An injected analyzer must not promote any suggestion to a confirmed constraint.
      if (proposal.suggestions.some(s => s.requirement.importance !== "unresolved" || s.requirement.origin !== "inferred"))
        throw new Error("Unconfirmed requirement invariant");
      return context.json(proposal);
    } catch { return context.json({ error: "Intent proposal failed" }, 502); }
  });

  app.post("/api/search/discover", async context => {
    const body: unknown = await context.req.json().catch(() => null);
    const parsed = SearchDiscoveryRequestSchema.safeParse(body);
    if (!parsed.success) return context.json({error:"Invalid discovery search request"},400);
    if (!dependencies.searchProvider) return context.json({error:"Search provider is not configured"},503);
    try {
      const result = await discoverPublicSources({
        request:parsed.data,provider:dependencies.searchProvider,
        ...(dependencies.searchPlanner ? {planner:dependencies.searchPlanner} : {}),
        signal:context.req.raw.signal,
      });
      return context.json(result);
    } catch {
      return context.json({error:"Public-source discovery failed"},502);
    }
  });

  app.post("/api/search", async (context) => {
    let body: unknown;
    try {
      body = await context.req.json();
    } catch {
      return context.json({ error: "Invalid JSON request body" }, 400);
    }

    const parsed = SearchRequestSchema.safeParse(body);
    if (!parsed.success) {
      return context.json({
        error: "Invalid search request",
        issues: parsed.error.issues.map(issue => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      }, 400);
    }

    const provider = dependencies.searchProvider;
    if (!provider) {
      return context.json({ error: "Search provider is not configured" }, 503);
    }

    try {
      const result = await provider.search({
        ...parsed.data,
        signal: context.req.raw.signal,
      });
      return context.json(result);
    } catch {
      return context.json({ error: "Search provider request failed" }, 502);
    }
  });

  // Local snapshots are an operator-selected public corpus, never live discovery.
  app.get("/api/sources/local", async (context) => {
    try {
      const captures = await dependencies.localSources?.list() ?? [];
      return context.json({ sources: captures.filter(verifiesCapture).map(c => ({
        versionId: c.version.id, title: c.source.title, url: c.source.url,
        kind: c.source.kind, acquiredAt: c.version.acquiredAt,
        characters: c.version.content.length,
      })) });
    } catch { return context.json({ error: "Local sources could not be read" }, 500); }
  });

  app.get("/api/sources/local/:id", async (context) => {
    const id = context.req.param("id");
    if (!/^[a-f0-9]{64}$/u.test(id)) return context.json({ error: "Invalid source version id" }, 400);
    try {
      const capture = await dependencies.localSources?.get(id);
      if (!capture || !verifiesCapture(capture) || capture.version.id !== id)
        return context.json({ error: "Source not found" }, 404);
      return context.json({ versionId: id, content: capture.version.content });
    } catch { return context.json({ error: "Local source could not be read" }, 500); }
  });

  app.post("/api/sources/local/:id/analyze", async (context) => {
    const id = context.req.param("id");
    if (!/^[a-f0-9]{64}$/u.test(id)) return context.json({ error: "Invalid source version id" }, 400);
    if (!dependencies.localSources || !dependencies.sourceAnalyzer)
      return context.json({ error: "Local sources or model not configured" }, 503);
    try {
      const capture = await dependencies.localSources.get(id);
      if (!capture || capture.version.id !== id) return context.json({ error: "Source not found" }, 404);
      const result = await analyzeStoredCapture(capture, dependencies.sourceAnalyzer, context.req.raw.signal);
      return context.json(result);
    } catch { return context.json({ error: "Local source analysis failed; snapshot retained" }, 502); }
  });

  app.post("/api/sources/analyze-batch", async context => {
    const body: unknown = await context.req.json().catch(() => null);
    const parsed = SourceAnalysisBatchRequestSchema.safeParse(body);
    if (!parsed.success) return context.json({error:"Invalid batch source analysis request"},400);
    if (!dependencies.contentProvider || !dependencies.sourceStore || !dependencies.sourceAnalyzer)
      return context.json({error:"Source content provider, snapshot store and model must be configured"},503);
    try {
      const result = await analyzeSelectedSources({
        request:parsed.data,contentProvider:dependencies.contentProvider,sourceStore:dependencies.sourceStore,
        sourceAnalyzer:dependencies.sourceAnalyzer,signal:context.req.raw.signal,
      });
      return context.json(result);
    } catch {
      return context.json({error:"Batch source analysis failed"},502);
    }
  });

  app.post("/api/sources/analyze", async (context) => {
    let body: unknown;
    try {
      body = await context.req.json();
    } catch {
      return context.json({ error: "Invalid JSON request body" }, 400);
    }

    const parsed = SourceAnalyzeRequestSchema.safeParse(body);
    if (!parsed.success) {
      return context.json({
        error: "Invalid source analysis request",
        issues: parsed.error.issues.map(issue => ({
          path: issue.path.join("."),
          message: issue.message,
        })),
      }, 400);
    }

    if (!dependencies.contentProvider) {
      return context.json({ error: "Source content provider is not configured" }, 503);
    }
    if (!dependencies.sourceStore) {
      return context.json({ error: "Source snapshot store is not configured" }, 503);
    }
    if (!dependencies.sourceAnalyzer) {
      return context.json({ error: "Model provider is not configured" }, 503);
    }

    try {
      const result = await analyzeSelectedSource({
        request: parsed.data,
        contentProvider: dependencies.contentProvider,
        sourceStore: dependencies.sourceStore,
        sourceAnalyzer: dependencies.sourceAnalyzer,
        signal: context.req.raw.signal,
      });
      return context.json(result);
    } catch (error) {
      if (error instanceof SourceTextUnavailableError) {
        return context.json({ error: "Selected source text is unavailable" }, 422);
      }
      if (error instanceof SourceSnapshotPersistenceError) {
        return context.json({ error: "Source snapshot could not be stored" }, 500);
      }
      if (error instanceof SourceClaimExtractionError) {
        return context.json({ error: "Source snapshot was stored, but model extraction failed" }, 502);
      }
      return context.json({ error: "Source analysis failed" }, 502);
    }
  });

  return app;
}
