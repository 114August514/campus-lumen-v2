import { describe, expect, test } from "bun:test";
import { groundIntentDraft } from "../src/requirements";
import { createApp } from "../src/server/app";
import { createLanguageModel } from "../src/ai/provider";
import { proposeIntent } from "../src/ai/requirements";

const text = "我想找暑期科研，必须在七月完成，最好线上。";
const draft = {
  goal: "暑期科研",
  suggestions: [
    { description: "七月完成", suggestedImportance: "hard", userQuote: "必须在七月完成" },
    { description: "线上", suggestedImportance: "soft", userQuote: "最好线上" },
    { description: "只考虑国内", suggestedImportance: "hard", userQuote: "只考虑国内" },
  ],
  questions: ["你感兴趣的研究领域是什么？"],
};
describe("intent proposals", () => {
  test("retains exact user quotes but requires explicit confirmation for all suggestions", () => {
    const result = groundIntentDraft(text, draft);
    expect(result.suggestions.map(s => s.requirement.importance)).toEqual(["unresolved", "unresolved", "unresolved"]);
    expect(result.suggestions.every(s => s.requirement.origin === "inferred")).toBe(true);
    expect(result.suggestions.map(s => s.suggestedImportance)).toEqual(["hard", "soft", "unresolved"]);
    expect(result.suggestions.map(s => s.userQuote)).toEqual(["必须在七月完成", "最好线上", null]);
  });
  test("accepts different domains without required opportunity categories", () => {
    for (const goal of ["选择科研项目", "比较实习", "寻找赛事", "比较租房方案"]) {
      expect(groundIntentDraft(goal, { goal, suggestions: [], questions: [] }).goal).toBe(goal);
    }
    expect(() => groundIntentDraft(text, { ...draft, questions: ["1", "2", "3", "4"] })).toThrow();
  });
  test("deduplicates suggestions and questions", () => {
    const result = groundIntentDraft(text, { ...draft, suggestions: [draft.suggestions[0], draft.suggestions[0]], questions: ["a", "a"] });
    expect(result.suggestions).toHaveLength(1);
    expect(result.questions).toEqual(["a"]);
  });
  test("endpoint validates requests and fails explicitly without a model", async () => {
    const request = (body: unknown) => ({ method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
    const app = createApp();
    expect((await app.request("/api/requirements/propose", request({ text: "" }))).status).toBe(400);
    expect((await app.request("/api/requirements/propose", request({ text }))).status).toBe(503);
    const configured = createApp({ intentAnalyzer: async input => groundIntentDraft(input, draft) });
    const response = await configured.request("/api/requirements/propose", request({ text }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(groundIntentDraft(text, draft));
  });
  test("endpoint rejects injected confirmed conditions and sanitizes failures", async () => {
    const proposal = groundIntentDraft(text, draft);
    const first = proposal.suggestions[0]!;
    first.requirement = { ...first.requirement, origin: "user", importance: "hard" };
    const request = { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ text }) };
    const app = createApp({ intentAnalyzer: async () => proposal });
    expect((await app.request("/api/requirements/propose", request)).status).toBe(502);
    const failure = createApp({ intentAnalyzer: async () => { throw new Error("private token"); } });
    const response = await failure.request("/api/requirements/propose", request);
    expect(response.status).toBe(502);
    expect(await response.text()).not.toContain("private token");
  });
  test("uses AI SDK against an OpenAI-compatible loopback gateway", async () => {
    let called = false;
    const server = Bun.serve({ hostname: "127.0.0.1", port: 0, fetch: async req => {
      expect(new URL(req.url).pathname).toBe("/v1/chat/completions");
      const body = await req.json() as { messages: unknown[]; model: string };
      expect(body.model).toBe("fixture-model");
      expect(JSON.stringify(body.messages)).toContain(text);
      called = true;
      return Response.json({ id: "fixture", object: "chat.completion", created: 1, model: "fixture-model",
        choices: [{ index: 0, finish_reason: "stop", message: { role: "assistant", content: JSON.stringify(draft) } }],
        usage: { prompt_tokens: 100, completion_tokens: 80, total_tokens: 180 },
      });
    } });
    try {
      const model = createLanguageModel({ baseURL: server.url.href + "v1", apiKey: "test-only", modelId: "fixture-model" });
      const result = await proposeIntent(model, text);
      expect(called).toBe(true);
      expect(result).toEqual(groundIntentDraft(text, draft));
    } finally { server.stop(true); }
  });
});
