import { z } from "zod";

const secureUrl = z.string().url().refine((value) => {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password;
  } catch { return false; }
}, "Only public HTTPS source URLs are supported");

export const ContentRequestSchema = z.object({
  urls: z.array(secureUrl).min(1).max(5),
  maxCharacters: z.number().int().min(1000).max(24_000).default(16_000),
  timeoutMs: z.number().int().min(1000).max(30_000).default(20_000),
}).strict();

export type ContentRequest = z.input<typeof ContentRequestSchema> & {
  signal?: AbortSignal;
};

export type RetrievedDocument = {
  providerResultId: string;
  url: string;
  title: string | null;
  reportedPublishedAt: string | null;
  author: string | null;
  text: string | null;
  characterCount: number;
};

export type ContentProviderResponse = {
  provider: string;
  requestId: string;
  costUsd: number | null;
  documents: RetrievedDocument[];
  unreturnedUrls: string[];
};

export interface ContentProvider {
  readonly name: string;
  getContents(request: ContentRequest): Promise<ContentProviderResponse>;
}
