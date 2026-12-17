import { describe, expect, test } from "bun:test";
import { createApp } from "../src/server/app";
import type { ContentProvider } from "../src/search/content-types";
import type { SourceAnalyzer } from "../src/server/source-analysis";
import type { SourceStore } from "../src/server/source-store";

const url = "https://env.ustc.edu.cn/notice";
const content = "Official notice. Undergraduate students may apply. Applications close on 30 June. Please submit the required form through the official portal.";

function deps(overrides: {
  contentProvider?: Partial<ContentProvider> | null;
  sourceStore?: Partial<SourceStore> | null;
  sourceAnalyzer?: SourceAnalyzer | null;
} = {}) {
  const contentProvider: ContentProvider | undefined = overrides.contentProvider === null ? undefined : {
    name: "exa",
    getContents: async () => ({
      provider: "exa", requestId: "contents-1", costUsd: 0.01,
      documents: [{
        providerResultId: "doc-1", url, title: "Official USTC notice",
        reportedPublishedAt: "2026-12-01", author: "USTC",
        text: content, characterCount: content.length,
      }],
      unreturnedUrls: [],
    }),
    ...overrides.contentProvider,
  };
  const sourceStore: SourceStore | undefined = overrides.sourceStore === null ? undefined : {
    save: async () => ({ created: true }),
    get: async () => null,
    ...overrides.sourceStore,
  };
  const sourceAnalyzer: SourceAnalyzer | undefined = overrides.sourceAnalyzer === null ? undefined : overrides.sourceAnalyzer ?? (async (source, subjectId) => ({
    sourceVersionId: source.id, textCoverage: "full",
    sourceCharacters: source.content.length, processedCharacters: source.content.length,
    proposals: [{
      id: "proposal-1", subjectId, statement: "Undergraduate students may apply.",
      quote: "Undergraduate students may apply.", categoryHint: "eligibility",
      temporalHint: null,
      evidence: [{
        sourceVersionId: source.id, start: source.content.indexOf("Undergraduate students may apply."),
        end: source.content.indexOf("Undergraduate students may apply.") + "Undergraduate students may apply.".length,
        quote: "Undergraduate students may apply.",
      }],
      grounding: "quote-attached",
    }],
  }));
  return {
    ...(contentProvider ? { contentProvider } : {}),
    ...(sourceStore ? { sourceStore } : {}),
    ...(sourceAnalyzer ? { sourceAnalyzer } : {}),
  };
}

const request = {
  method: "POST",
  headers: { "content-type": "application/json" },
  body: JSON.stringify({ url, title: "Search result title", kind: "research" }),
};

describe("Hono selected-source analysis route", () => {
  test("returns an explicit configuration error when required adapters are missing", async () => {
    const app = createApp(deps({ contentProvider: null }));
    const response = await app.request("/api/sources/analyze", request);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Source content provider is not configured" });
  });

  test("retrieves, snapshots and extracts claims for a selected source", async () => {
    let saved = false;
    const app = createApp(deps({
      sourceStore: { save: async () => { saved = true; return { created: true }; } },
    }));
    const response = await app.request("/api/sources/analyze", request);
    expect(response.status).toBe(200);
    const body = await response.json() as {
      source: { sourceVersionId: string; title: string; captureMethod: string; stored: boolean };
      extraction: { sourceVersionId: string; proposals: Array<{ grounding: string; evidence: unknown[] }> };
    };
    expect(saved).toBe(true);
    expect(body.source.title).toBe("Official USTC notice");
    expect(body.source.captureMethod).toBe("provider-extracted");
    expect(body.source.stored).toBe(true);
    expect(body.extraction.sourceVersionId).toBe(body.source.sourceVersionId);
    expect(body.extraction.proposals[0]?.grounding).toBe("quote-attached");
    expect(body.extraction.proposals[0]?.evidence).toHaveLength(1);
  });

  test("returns 503 when the model is not configured", async () => {
    const app = createApp(deps({ sourceAnalyzer: null }));
    const response = await app.request("/api/sources/analyze", request);
    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({ error: "Model provider is not configured" });
  });

  test("returns 422 when the selected source has no retrievable text", async () => {
    const app = createApp(deps({
      contentProvider: { getContents: async () => ({
        provider: "exa", requestId: "empty", costUsd: null, documents: [], unreturnedUrls: [url],
      }) },
    }));
    const response = await app.request("/api/sources/analyze", request);
    expect(response.status).toBe(422);
  });

  test("reports persistence and extraction failures without leaking details", async () => {
    const storeApp = createApp(deps({ sourceStore: { save: async () => { throw new Error("private filesystem path"); } } }));
    const storeResponse = await storeApp.request("/api/sources/analyze", request);
    expect(storeResponse.status).toBe(500);
    expect(await storeResponse.text()).not.toContain("private filesystem path");

    const modelApp = createApp(deps({ sourceAnalyzer: async () => { throw new Error("secret model key"); } }));
    const modelResponse = await modelApp.request("/api/sources/analyze", request);
    expect(modelResponse.status).toBe(502);
    expect(await modelResponse.text()).not.toContain("secret model key");
  });

  test("rejects malformed and non-HTTPS source URLs", async () => {
    const app = createApp(deps());
    const response = await app.request("/api/sources/analyze", {
      ...request,
      body: JSON.stringify({ url: "http://example.org", title: "Unsafe" }),
    });
    expect(response.status).toBe(400);
  });
});
