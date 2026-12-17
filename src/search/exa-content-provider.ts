// Server-side only: page text and EXA_API_KEY must never enter browser bundles.
import Exa from "exa-js";
import { providerEndpoint } from "../server/provider-endpoint";
import type { ContentProvider, ContentProviderResponse, ContentRequest } from "./content-types";
import { ContentRequestSchema } from "./content-types";

type ExaContentsOptions = {
  text: { maxCharacters: number };
  livecrawl: "preferred";
};

type ExaContentsResponse = {
  requestId: string;
  costDollars?: { total: number };
  results: Array<{
    id: string;
    url: string;
    title: string | null;
    publishedDate?: string;
    author?: string;
    text?: string;
  }>;
};

export interface ExaContentsClient {
  getContents(
    urls: string[],
    options: ExaContentsOptions,
    requestOptions?: { signal?: AbortSignal; timeout?: number },
  ): Promise<ExaContentsResponse>;
}

function canonicalUrl(value: string): string {
  const url = new URL(value);
  url.hash = "";
  return url.href;
}

export class ExaContentProvider implements ContentProvider {
  readonly name = "exa";
  private readonly client: ExaContentsClient;

  constructor(apiKey: string, client?: ExaContentsClient, baseURL?: string) {
    if (!apiKey.trim()) throw new Error("EXA_API_KEY must be configured");
    this.client = client ?? new Exa(apiKey, baseURL ? providerEndpoint(baseURL) : undefined, { timeout: 20_000, warnings: "silent" });
  }

  async getContents(request: ContentRequest): Promise<ContentProviderResponse> {
    const { signal, ...input } = request;
    const parsed = ContentRequestSchema.parse(input);
    const response = await this.client.getContents(
      parsed.urls,
      { text: { maxCharacters: parsed.maxCharacters }, livecrawl: "preferred" },
      { ...(signal ? { signal } : {}), timeout: parsed.timeoutMs },
    );
    const documents = response.results.map(result => {
      const text = result.text?.trim() || null;
      return {
        providerResultId: result.id,
        url: result.url,
        title: result.title,
        reportedPublishedAt: result.publishedDate ?? null,
        author: result.author ?? null,
        text,
        characterCount: text?.length ?? 0,
      };
    });
    const returned = new Set(documents.map(document => canonicalUrl(document.url)));
    return {
      provider: this.name,
      requestId: response.requestId,
      costUsd: response.costDollars?.total ?? null,
      documents,
      unreturnedUrls: parsed.urls.filter(url => !returned.has(canonicalUrl(url))),
    };
  }
}

export function exaContentProviderFromEnv(env: NodeJS.ProcessEnv = process.env): ExaContentProvider {
  const apiKey = env.EXA_API_KEY?.trim();
  if (!apiKey) throw new Error("EXA_API_KEY is not configured");
  return new ExaContentProvider(apiKey, undefined, env.EXA_BASE_URL?.trim() || undefined);
}
