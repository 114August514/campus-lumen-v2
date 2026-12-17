import { describe, expect, test } from "bun:test";
import { createSourceVersionFromText } from "../src/acquisition";
import { groundClaimDrafts } from "../src/ai/extraction";
import { createApp } from "../src/server/app";

const capture = createSourceVersionFromText({
  url: "https://example.org/notice", title: "Local public notice", kind: "research",
}, "Undergraduates may apply. Deadline is June 30.", { captureMethod: "direct-http" });
const id = capture.version.id;
const localSources = {
  list: async () => [capture],
  get: async (key: string) => key === id ? capture : null,
};

describe("public snapshot workflow without search credentials", () => {
  test("lists actual metadata and exposes exact stored text without a model", async () => {
    const app = createApp({ localSources });
    const list = await app.request("/api/sources/local");
    expect(await list.json()).toMatchObject({ sources: [{ versionId: id, title: capture.source.title }] });
    const source = await app.request("/api/sources/local/" + id);
    expect(await source.json()).toEqual({ versionId: id, content: capture.version.content });
    expect((await app.request("/api/sources/local/" + id + "/analyze", { method: "POST" })).status).toBe(503);
  });
  test("analyzes a stored version without network acquisition and rejects missing ids", async () => {
    const app = createApp({
      localSources,
      sourceAnalyzer: async (source, subjectId) => ({
        sourceVersionId: source.id, textCoverage: "full", sourceCharacters: source.content.length,
        processedCharacters: source.content.length,
        proposals: groundClaimDrafts(subjectId, source, [{ statement: "Undergraduates may apply.", quote: "Undergraduates may apply.", category: "eligibility" }]),
      }),
    });
    const response = await app.request("/api/sources/local/" + id + "/analyze", { method: "POST" });
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      source: { sourceVersionId: id, captureMethod: "direct-http", stored: false },
      extraction: { proposals: [{ grounding: "quote-attached", evidence: [{ sourceVersionId: id, start: 0, end: 25 }] }] },
    });
    expect((await app.request("/api/sources/local/" + "a".repeat(64))).status).toBe(404);
    expect((await app.request("/api/sources/local/not-an-id/analyze", { method: "POST" })).status).toBe(400);
  });
  test("rejects an analyzer output attached to the wrong version", async () => {
    const app = createApp({ localSources, sourceAnalyzer: async () => ({
      sourceVersionId: "wrong", textCoverage: "full", sourceCharacters: 0, processedCharacters: 0, proposals: [],
    }) });
    expect((await app.request("/api/sources/local/" + id + "/analyze", { method: "POST" })).status).toBe(502);
  });
});
