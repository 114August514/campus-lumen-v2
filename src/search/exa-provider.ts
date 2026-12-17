// Server-side only: never import this module into browser code; EXA_API_KEY must stay on the server.
import Exa from "exa-js";
import { providerEndpoint } from "../server/provider-endpoint";
import type { SearchProviderResponse, SearchRequest, SearchProvider } from "./types";
import { SearchRequestSchema } from "./types";

type ExaSearchOptions = {
  type: "auto";
  numResults: number;
  contents: { highlights: true };
  objective?: string;
  includeDomains?: string[];
  excludeDomains?: string[];
  startPublishedDate?: string;
};

type ExaSearchResponse = {
  requestId: string;
  searchTime?: number;
  resolvedSearchType?: string;
  costDollars?: { total: number };
  warnings?: Array<{ message: string }>;
  notices?: Array<{ message: string }>;
  results: Array<{
    id: string;
    url: string;
    title: string | null;
    publishedDate?: string;
    author?: string;
    score?: number;
    highlights?: string[];
  }>;
};

export interface ExaSearchClient {
  search(
    query: string,
    options: ExaSearchOptions,
    requestOptions?: { signal?: AbortSignal; timeout?: number },
  ): Promise<ExaSearchResponse>;
}

export class ExaSearchProvider implements SearchProvider {
  readonly name = "exa";
  private readonly client: ExaSearchClient;

  constructor(apiKey: string, client?: ExaSearchClient, baseURL?: string) {
    if (!apiKey.trim()) throw new Error("EXA_API_KEY must be configured");
    this.client = client ?? new Exa(apiKey, baseURL ? providerEndpoint(baseURL) : undefined, { timeout: 15_000, warnings: "silent" });
  }

  async search(request: SearchRequest): Promise<SearchProviderResponse> {
    const { signal, ...input } = request;
    const parsed = SearchRequestSchema.parse(input);
    const options: ExaSearchOptions = {
      type: "auto",
      numResults: parsed.limit,
      contents: { highlights: true },
      ...(parsed.objective ? { objective: parsed.objective } : {}),
      ...(parsed.includeDomains ? { includeDomains: parsed.includeDomains } : {}),
      ...(parsed.excludeDomains ? { excludeDomains: parsed.excludeDomains } : {}),
      ...(parsed.publishedAfter ? { startPublishedDate: parsed.publishedAfter } : {}),
    };
    const response = await this.client.search(parsed.query, options, {
      ...(signal ? { signal } : {}),
      timeout: parsed.timeoutMs,
    });

    return {
      provider: this.name,
      requestId: response.requestId,
      searchTimeMs: response.searchTime ?? null,
      resolvedSearchType: response.resolvedSearchType ?? null,
      costUsd: response.costDollars?.total ?? null,
      warnings: response.warnings?.map(warning => warning.message) ?? [],
      notices: response.notices?.map(notice => notice.message) ?? [],
      results: response.results.map((result, index) => ({
        rank: index + 1,
        providerResultId: result.id,
        url: result.url,
        title: result.title,
        publishedAt: result.publishedDate ?? null,
        author: result.author ?? null,
        providerScore: result.score ?? null,
        highlights: result.highlights ?? [],
      })),
    };
  }
}

export function exaSearchProviderFromEnv(env: NodeJS.ProcessEnv = process.env): ExaSearchProvider {
  const apiKey = env.EXA_API_KEY?.trim();
  if (!apiKey) throw new Error("EXA_API_KEY is not configured");
  return new ExaSearchProvider(apiKey, undefined, env.EXA_BASE_URL?.trim() || undefined);
}
