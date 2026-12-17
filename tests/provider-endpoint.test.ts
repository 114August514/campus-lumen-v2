import { expect, test } from "bun:test";
import { providerEndpoint } from "../src/server/provider-endpoint";
import { exaSearchProviderFromEnv } from "../src/search/exa-provider";
import { exaContentProviderFromEnv } from "../src/search/exa-content-provider";

test("provider endpoints are trusted HTTPS or HTTP loopback configuration", () => {
  expect(providerEndpoint("https://proxy.example.com/exa/")).toBe("https://proxy.example.com/exa");
  expect(providerEndpoint("http://127.0.0.1:3425/v1")).toBe("http://127.0.0.1:3425/v1");
  for (const url of ["http://proxy.example.com", "https://user:pass@example.com", "https://example.com/?key=secret", "https://example.com/#fragment"]) {
    expect(() => providerEndpoint(url)).toThrow("HTTPS");
  }
  expect(() => exaSearchProviderFromEnv({ EXA_API_KEY: "fixture", EXA_BASE_URL: "http://example.com" })).toThrow("HTTPS");
  expect(() => exaContentProviderFromEnv({ EXA_API_KEY: "fixture", EXA_BASE_URL: "http://example.com" })).toThrow("HTTPS");
});

test("both Exa SDK adapters use the configured compatible endpoint", async () => {
  const paths: string[] = [];
  const url = "https://example.org/notice";
  const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: async req => {
    const path = new URL(req.url).pathname;
    paths.push(path);
    expect(req.headers.get("x-api-key")).toBe("test-only");
    return Response.json({
      requestId: "fixture",
      results: [{ id: "1", url, title: "Fixture", text: "Fixture text", highlights: ["Fixture"] }],
    });
  } });
  try {
    const env = { EXA_API_KEY: "test-only", EXA_BASE_URL: server.url.href + "exa" };
    const search = await exaSearchProviderFromEnv(env).search({ query: "fixture query" });
    const content = await exaContentProviderFromEnv(env).getContents({ urls: [url] });
    expect(paths).toEqual(["/exa/search", "/exa/contents"]);
    expect(search.results[0]?.url).toBe(url);
    expect(content.documents[0]?.text).toBe("Fixture text");
  } finally { server.stop(true); }
});
