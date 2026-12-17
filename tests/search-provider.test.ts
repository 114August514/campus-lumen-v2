import { describe, expect, test } from "bun:test";
import { ExaSearchProvider, exaSearchProviderFromEnv, type ExaSearchClient } from "../src/search/exa-provider";

describe("Exa search provider adapter", () => {
  test("maps provider results without treating snippets or scores as evidence/confidence", async () => {
    let received: unknown[] = [];
    const client: ExaSearchClient = {
      search: async (query, options, requestOptions) => {
        received = [query, options, requestOptions];
        return {
          requestId: "request-1",
          searchTime: 412,
          resolvedSearchType: "neural",
          costDollars: { total: 0.007 },
          warnings: [],
          notices: [{ message: "A restriction was relaxed." }],
          results: [{
            id: "exa-result-1", url: "https://env.ustc.edu.cn/notice",
            title: "Official research notice", publishedDate: "2026-12-01",
            author: "USTC", score: 0.81, highlights: ["Applicants must be undergraduates."],
          }],
        };
      },
    };
    const provider = new ExaSearchProvider("test-key", client);
    const response = await provider.search({
      query: "USTC undergraduate summer research",
      objective: "Find official primary-source opportunities and eligibility facts.",
      includeDomains: ["ustc.edu.cn"],
      publishedAfter: "2026-01-01",
      limit: 5,
      timeoutMs: 7000,
    });
    expect(received[0]).toBe("USTC undergraduate summer research");
    expect(received[1]).toMatchObject({
      type: "auto", numResults: 5, contents: { highlights: true },
      includeDomains: ["ustc.edu.cn"], startPublishedDate: "2026-01-01",
    });
    expect(received[2]).toMatchObject({ timeout: 7000 });
    expect(response).toMatchObject({
      provider: "exa", requestId: "request-1", searchTimeMs: 412,
      resolvedSearchType: "neural", costUsd: 0.007,
      notices: ["A restriction was relaxed."],
      results: [{
        rank: 1, providerResultId: "exa-result-1",
        url: "https://env.ustc.edu.cn/notice",
        title: "Official research notice", publishedAt: "2026-12-01",
        author: "USTC", providerScore: 0.81,
        highlights: ["Applicants must be undergraduates."],
      }],
    });
    expect("evidence" in response.results[0]!).toBe(false);
    expect("confidence" in response.results[0]!).toBe(false);
  });

  test("passes an abort signal through to the mature SDK", async () => {
    const signal = AbortSignal.timeout(1000);
    let receivedSignal: AbortSignal | undefined;
    const client: ExaSearchClient = {
      search: async (_query, _options, requestOptions) => {
        receivedSignal = requestOptions?.signal;
        return { requestId: "r", results: [] };
      },
    };
    await new ExaSearchProvider("test-key", client).search({ query: "USTC", signal });
    expect(receivedSignal).toBe(signal);
  });

  test("rejects malformed queries, domain filters and missing credentials", async () => {
    const provider = new ExaSearchProvider("test-key", {
      search: async () => ({ requestId: "r", results: [] }),
    });
    await expect(provider.search({ query: " " })).rejects.toThrow();
    await expect(provider.search({ query: "USTC", limit: 11 })).rejects.toThrow();
    await expect(provider.search({ query: "USTC", includeDomains: ["https://ustc.edu.cn"] })).rejects.toThrow();
    await expect(provider.search({ query: "USTC", publishedAfter: "yesterday" })).rejects.toThrow();
    expect(() => new ExaSearchProvider(" ")).toThrow("EXA_API_KEY");
    expect(() => exaSearchProviderFromEnv({})).toThrow("EXA_API_KEY");
  });

  test("returns an empty result set without inventing candidates", async () => {
    const provider = new ExaSearchProvider("test-key", {
      search: async () => ({ requestId: "empty", results: [] }),
    });
    const response = await provider.search({ query: "rare opportunity" });
    expect(response.results).toEqual([]);
  });
});
