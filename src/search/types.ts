import { z } from "zod";

const domain = z.string().trim().min(1).max(253).regex(
  /^(?=.{1,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)*[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i,
  "Expected a domain name without scheme or path",
);

export const SearchRequestSchema = z.object({
  query: z.string().trim().min(2).max(4000),
  objective: z.string().trim().max(4096).optional(),
  limit: z.number().int().min(1).max(10).default(8),
  includeDomains: z.array(domain).max(20).optional(),
  excludeDomains: z.array(domain).max(20).optional(),
  publishedAfter: z.union([z.iso.date(), z.iso.datetime({ offset: true })]).optional(),
  timeoutMs: z.number().int().min(1000).max(30_000).default(15_000),
}).strict();

export type SearchRequest = z.input<typeof SearchRequestSchema> & {
  signal?: AbortSignal;
};

export type SearchProviderResult = {
  rank: number;
  providerResultId: string;
  url: string;
  title: string | null;
  publishedAt: string | null;
  author: string | null;
  providerScore: number | null;
  /** Search snippets, not verified Evidence records. */
  highlights: string[];
};

export type SearchProviderResponse = {
  provider: string;
  requestId: string;
  searchTimeMs: number | null;
  resolvedSearchType: string | null;
  costUsd: number | null;
  warnings: string[];
  notices: string[];
  results: SearchProviderResult[];
};

export interface SearchProvider {
  readonly name: string;
  search(request: SearchRequest): Promise<SearchProviderResponse>;
}
