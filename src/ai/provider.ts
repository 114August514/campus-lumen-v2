// Server-side only: model API credentials must never enter browser bundles.
import { createOpenAICompatible } from "@ai-sdk/openai-compatible";
import type { LanguageModel } from "ai";

export interface ModelConfig {
  baseURL: string;
  apiKey?: string;
  modelId: string;
  supportsStructuredOutputs?: boolean;
}

export function createLanguageModel(config: ModelConfig): LanguageModel {
  const url = new URL(config.baseURL);
  const loopback = ["127.0.0.1", "localhost", "[::1]"].includes(url.hostname);
  if (url.username || url.password || url.hash || url.search ||
      (url.protocol !== "https:" && !(url.protocol === "http:" && loopback))) {
    throw new Error("Model endpoint must use HTTPS or an HTTP loopback address");
  }
  if (!config.modelId.trim()) throw new Error("Model id is required");
  const provider = createOpenAICompatible({
    name: "campusLumen",
    baseURL: url.toString().replace(/\/$/u, ""),
    ...(config.apiKey ? { apiKey: config.apiKey } : {}),
    supportsStructuredOutputs: config.supportsStructuredOutputs ?? false,
  });
  return provider.chatModel(config.modelId);
}

export function modelConfigFromEnv(env: NodeJS.ProcessEnv = process.env): ModelConfig {
  const baseURL = env.CAMPUS_LUMEN_LLM_BASE_URL?.trim();
  const modelId = env.CAMPUS_LUMEN_LLM_MODEL?.trim();
  if (!baseURL || !modelId) {
    throw new Error("Set CAMPUS_LUMEN_LLM_BASE_URL and CAMPUS_LUMEN_LLM_MODEL");
  }
  const apiKey = env.CAMPUS_LUMEN_LLM_API_KEY?.trim();
  return {
    baseURL,
    modelId,
    ...(apiKey ? { apiKey } : {}),
    supportsStructuredOutputs: env.CAMPUS_LUMEN_LLM_STRUCTURED_OUTPUTS === "true",
  };
}

export function configuredModel(env: NodeJS.ProcessEnv = process.env) {
  const config = modelConfigFromEnv(env);
  return { model: createLanguageModel(config), modelId: config.modelId };
}
