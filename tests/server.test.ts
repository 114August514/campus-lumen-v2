import { describe, expect, test } from "bun:test";
import { createApp } from "../src/server/app";
import type { SearchProvider, SearchProviderResponse, SearchRequest } from "../src/search/types";

const response: SearchProviderResponse = {
  provider: "fake",
  requestId: "request-1",
  searchTimeMs: 25,
  resolvedSearchType: "test",
  costUsd: 0,
  warnings: [],
  notices: [],
  results: [{
    rank: 1,
    providerResultId: "result-1",
    url: "https://example.org/opportunity",
    title: "Example opportunity",
    publishedAt: null,
    author: null,
    providerScore: 0.5,
    highlights: ["A source snippet, not verified evidence."],
  }],
};

describe("Hono API boundary", () => {
  test("health reports whether a provider is configured without exposing secrets", async () => {
    const app = createApp();
    const result = await app.request("/api/health");
    expect(result.status).toBe(200);
    expect(await result.json()).toEqual({ status: "ok", searchProvider: null, searchPlannerConfigured: false, contentProvider: null, modelConfigured: false, sourceStoreConfigured: false });
  });

  test("health reports whether optional query planning is enabled", async () => {
    const app = createApp({ searchPlanner: async () => ({
      strategy:"direct",queries:[{query:"research",purpose:"original"}],warnings:[],
    }) });
    const result = await app.request("/api/health");
    expect((await result.json() as {searchPlannerConfigured:boolean}).searchPlannerConfigured).toBe(true);
  });

  test("rejects malformed JSON and invalid search requests", async () => {
    const app = createApp();
    const malformed = await app.request("/api/search", {
      method: "POST", headers: { "content-type": "application/json" }, body: "{",
    });
    expect(malformed.status).toBe(400);
    const invalid = await app.request("/api/search", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: " " }),
    });
    expect(invalid.status).toBe(400);
  });

  test("returns an explicit not-configured response rather than fake results", async () => {
    const app = createApp();
    const result = await app.request("/api/search", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "USTC undergraduate research" }),
    });
    expect(result.status).toBe(503);
    expect(await result.json()).toEqual({ error: "Search provider is not configured" });
  });

  test("validates requests and forwards cancellation to the provider", async () => {
    let received: SearchRequest | undefined;
    const provider: SearchProvider = {
      name: "fake",
      search: async (request) => { received = request; return response; },
    };
    const app = createApp({ searchProvider: provider });
    const controller = new AbortController();
    const result = await app.request("/api/search", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        query: "USTC undergraduate research",
        includeDomains: ["ustc.edu.cn"],
        limit: 5,
      }),
      signal: controller.signal,
    });
    expect(result.status).toBe(200);
    expect(received?.query).toBe("USTC undergraduate research");
    expect(received?.includeDomains).toEqual(["ustc.edu.cn"]);
    expect(received?.limit).toBe(5);
    expect(received?.signal).toBeInstanceOf(AbortSignal);
    expect(await result.json()).toEqual(response);
  });

  test("sanitizes upstream provider failures", async () => {
    const provider: SearchProvider = {
      name: "fake",
      search: async () => { throw new Error("secret api key or upstream response"); },
    };
    const app = createApp({ searchProvider: provider });
    const result = await app.request("/api/search", {
      method: "POST", headers: { "content-type": "application/json" },
      body: JSON.stringify({ query: "USTC undergraduate research" }),
    });
    expect(result.status).toBe(502);
    expect(await result.text()).not.toContain("secret");
  });
});
