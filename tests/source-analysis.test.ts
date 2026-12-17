import { describe, expect, test } from "bun:test";
import { analyzeSelectedSource, SourceClaimExtractionError, SourceSnapshotPersistenceError, SourceTextUnavailableError } from "../src/server/source-analysis";
import type { ContentProvider } from "../src/search/content-types";
import type { SourceStore } from "../src/server/source-store";
import type { ExtractionResult } from "../src/ai/extraction";

const url = "https://env.ustc.edu.cn/notice";
const text = "Official notice. Undergraduate students may apply. Applications close on 30 June. Please submit the required form through the official portal.";

function providers(overrides: {
  contentProvider?: Partial<ContentProvider>;
  sourceStore?: Partial<SourceStore>;
  sourceAnalyzer?: (source: import("../src/domain").SourceVersion, subjectId: string, signal?: AbortSignal) => Promise<ExtractionResult>;
} = {}) {
  const contentProvider: ContentProvider = {
    name: "exa",
    getContents: async () => ({
      provider: "exa", requestId: "content-1", costUsd: 0.01,
      documents: [{
        providerResultId: "doc-1", url, title: "Official USTC notice",
        reportedPublishedAt: "2026-12-01", author: "USTC",
        text, characterCount: text.length,
      }],
      unreturnedUrls: [],
    }),
    ...overrides.contentProvider,
  };
  const sourceStore: SourceStore = {
    save: async () => ({ created: true }),
    get: async () => null,
    ...overrides.sourceStore,
  };
  const extraction: ExtractionResult = {
    sourceVersionId: "version-1", textCoverage: "full", sourceCharacters: text.length,
    processedCharacters: text.length,
    proposals: [{
      id: "proposal-1", subjectId: "source-id", statement: "Undergraduate students may apply.",
      quote: "Undergraduate students may apply.", categoryHint: "eligibility",
      temporalHint: null, evidence: [], grounding: "unanchored",
    }],
  };
  const sourceAnalyzer = overrides.sourceAnalyzer ?? (async (source) => ({ ...extraction, sourceVersionId: source.id }));
  return { contentProvider, sourceStore, sourceAnalyzer };
}

describe("selected source analysis pipeline", () => {
  test("retrieves selected text, persists a deterministic snapshot, then proposes claims", async () => {
    const deps = providers();
    let saved: unknown;
    let analyzed: { sourceId: string; subjectId: string; signal?: AbortSignal } | undefined;
    deps.sourceStore.save = async capture => { saved = capture; return { created: true }; };
    const originalAnalyzer = deps.sourceAnalyzer;
    deps.sourceAnalyzer = async (source, subjectId, signal) => {
      analyzed = { sourceId: source.id, subjectId, ...(signal ? { signal } : {}) };
      return originalAnalyzer(source, subjectId, signal);
    };
    const signal = AbortSignal.timeout(1000);
    const result = await analyzeSelectedSource({
      request: { url, title: "Search result title", kind: "research" },
      ...deps,
      signal,
    });
    expect((saved as { captureMethod: string }).captureMethod).toBe("provider-extracted");
    expect(analyzed?.sourceId).toBe(result.source.sourceVersionId);
    expect(analyzed?.subjectId).toMatch(/^source:/);
    expect(analyzed?.signal).toBe(signal);
    expect(result.source).toMatchObject({
      title: "Official USTC notice", url, reportedPublishedAt: "2026-12-01",
      captureMethod: "provider-extracted", stored: true,
    });
    expect(result.source.contentCharacters).toBe(text.length);
    expect(result.extraction.proposals).toHaveLength(1);
  });

  test("does not invent content when provider returns no text", async () => {
    const deps = providers({
      contentProvider: { getContents: async () => ({
        provider: "exa", requestId: "empty", costUsd: null, documents: [], unreturnedUrls: [url],
      }) },
    });
    await expect(analyzeSelectedSource({
      request: { url, title: "Empty", kind: "unknown" }, ...deps,
    })).rejects.toBeInstanceOf(SourceTextUnavailableError);
  });

  test("does not run model extraction if snapshot persistence fails", async () => {
    let analyzed = false;
    const deps = providers({
      sourceStore: { save: async () => { throw new Error("disk error"); } },
      sourceAnalyzer: async () => { analyzed = true; throw new Error("should not run"); },
    });
    await expect(analyzeSelectedSource({
      request: { url, title: "Notice" }, ...deps,
    })).rejects.toBeInstanceOf(SourceSnapshotPersistenceError);
    expect(analyzed).toBe(false);
  });

  test("retains the snapshot if claim extraction fails", async () => {
    let saved = false;
    const deps = providers({
      sourceStore: { save: async () => { saved = true; return { created: true }; } },
      sourceAnalyzer: async () => { throw new Error("model failed"); },
    });
    await expect(analyzeSelectedSource({
      request: { url, title: "Notice" }, ...deps,
    })).rejects.toBeInstanceOf(SourceClaimExtractionError);
    expect(saved).toBe(true);
  });

  test("rejects non-HTTPS and malformed source requests", async () => {
    const deps = providers();
    await expect(analyzeSelectedSource({
      request: { url: "http://example.org", title: "Unsafe" }, ...deps,
    })).rejects.toThrow();
  });
});
