import { describe, expect, test } from "bun:test";
import { ExaContentProvider, type ExaContentsClient } from "../src/search/exa-content-provider";

describe("Exa selected-source content provider", () => {
  test("retrieves text only for explicitly selected HTTPS URLs", async () => {
    let received: unknown[] = [];
    const client: ExaContentsClient = {
      getContents: async (urls, options, requestOptions) => {
        received = [urls, options, requestOptions];
        return {
          requestId: "contents-1",
          costDollars: { total: 0.02 },
          results: [{
            id: "doc-1", url: "https://env.ustc.edu.cn/notice",
            title: "Official notice", publishedDate: "2026-12-01",
            author: "USTC", text: "Applicants must submit the form by 30 June.",
          }],
        };
      },
    };
    const signal = AbortSignal.timeout(1000);
    const provider = new ExaContentProvider("test-key", client);
    const result = await provider.getContents({
      urls: ["https://env.ustc.edu.cn/notice"],
      maxCharacters: 12000, timeoutMs: 9000, signal,
    });
    expect(received[0]).toEqual(["https://env.ustc.edu.cn/notice"]);
    expect(received[1]).toEqual({ text: { maxCharacters: 12000 }, livecrawl: "preferred" });
    expect(received[2]).toMatchObject({ timeout: 9000, signal });
    expect(result).toMatchObject({
      provider: "exa", requestId: "contents-1", costUsd: 0.02,
      documents: [{
        providerResultId: "doc-1", url: "https://env.ustc.edu.cn/notice", title: "Official notice",
        reportedPublishedAt: "2026-12-01", author: "USTC",
        text: "Applicants must submit the form by 30 June.",
        characterCount: 43,
      }],
      unreturnedUrls: [],
    });
  });

  test("preserves missing content and unreturned URLs rather than inventing text", async () => {
    const client: ExaContentsClient = {
      getContents: async () => ({
        requestId: "partial",
        results: [{
          id: "doc-1", url: "https://example.org/a", title: null,
        }],
      }),
    };
    const result = await new ExaContentProvider("test-key", client).getContents({
      urls: ["https://example.org/a", "https://example.org/b"],
    });
    expect(result.documents[0]).toMatchObject({ text: null, characterCount: 0, title: null });
    expect(result.unreturnedUrls).toEqual(["https://example.org/b"]);
  });

  test("rejects insecure URLs, too many pages and missing credentials", async () => {
    const provider = new ExaContentProvider("test-key", {
      getContents: async () => ({ requestId: "r", results: [] }),
    });
    await expect(provider.getContents({ urls: ["http://example.org/a"] })).rejects.toThrow();
    await expect(provider.getContents({ urls: Array.from({ length: 6 }, (_, i) => "https://example.org/" + i) })).rejects.toThrow();
    expect(() => new ExaContentProvider(" ")).toThrow("EXA_API_KEY");
  });
});
