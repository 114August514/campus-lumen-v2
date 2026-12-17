import { describe, expect, test } from "bun:test";
import { createLanguageModel, modelConfigFromEnv } from "../src/ai/provider";

describe("OpenAI-compatible model provider configuration", () => {
  test("accepts HTTPS endpoints and local HTTP tunnels", () => {
    expect(() => createLanguageModel({ baseURL: "https://models.example.org/v1", modelId: "test" })).not.toThrow();
    expect(() => createLanguageModel({ baseURL: "http://127.0.0.1:18963/v1", modelId: "test" })).not.toThrow();
    expect(() => createLanguageModel({ baseURL: "http://localhost:1234/v1", modelId: "test" })).not.toThrow();
  });
  test("rejects insecure remote endpoints and embedded credentials", () => {
    expect(() => createLanguageModel({ baseURL: "http://models.example.org/v1", modelId: "test" })).toThrow("HTTPS");
    expect(() => createLanguageModel({ baseURL: "https://user:secret@models.example.org/v1", modelId: "test" })).toThrow("HTTPS");
    expect(() => createLanguageModel({ baseURL: "https://models.example.org/v1?token=secret", modelId: "test" })).toThrow("HTTPS");
  });
  test("requires model and endpoint configuration", () => {
    expect(() => createLanguageModel({ baseURL: "https://models.example.org/v1", modelId: " " })).toThrow("Model id");
    expect(() => modelConfigFromEnv({})).toThrow("CAMPUS_LUMEN_LLM_BASE_URL");
  });
  test("structured output capability is opt-in, not assumed", () => {
    const config = modelConfigFromEnv({
      CAMPUS_LUMEN_LLM_BASE_URL: "https://models.example.org/v1",
      CAMPUS_LUMEN_LLM_MODEL: "test",
    });
    expect(config.supportsStructuredOutputs).toBe(false);
    expect(modelConfigFromEnv({
      CAMPUS_LUMEN_LLM_BASE_URL: "https://models.example.org/v1",
      CAMPUS_LUMEN_LLM_MODEL: "test",
      CAMPUS_LUMEN_LLM_STRUCTURED_OUTPUTS: "true",
    }).supportsStructuredOutputs).toBe(true);
  });
});
