import { z } from "zod";
import { createSourceVersionFromText, type Capture, type PublicSource } from "../acquisition";
import type { ContentProvider } from "../search/content-types";
import type { SourceStore } from "./source-store";
import { analyzeStoredCapture, type SourceAnalyzer, type SourceAnalysisResponse } from "./source-analysis";

const httpsUrl = z.string().url().refine(value => {
  const url = new URL(value);
  return url.protocol === "https:" && !url.username && !url.password && !url.port;
}, "Only public HTTPS URLs without credentials or custom ports are supported");

export const SourceAnalysisBatchRequestSchema = z.object({
  sources: z.array(z.object({
    url: httpsUrl,
    title: z.string().trim().min(1).max(200),
    kind: z.string().trim().min(1).max(64).default("unknown"),
  }).strict()).min(1).max(5),
  maxCharacters: z.number().int().min(1000).max(24_000).default(16_000),
}).strict().superRefine((value, ctx) => {
  const urls = value.sources.map(source => canonicalUrl(source.url));
  if (new Set(urls).size !== urls.length) ctx.addIssue({code:"custom",message:"Duplicate source URL"});
});

function canonicalUrl(value: string): string {
  const url = new URL(value);
  url.hash = "";
  return url.href;
}

export type SourceAnalysisBatchItem = {
  url: string;
  title: string;
  status: "done" | "not-returned" | "retrieval-failed" | "persistence-failed" | "extraction-failed" | "cancelled";
  source?: SourceAnalysisResponse["source"];
  extraction?: SourceAnalysisResponse["extraction"];
};
export type SourceAnalysisBatchResponse = {
  provider: string;
  requestId: string | null;
  costUsd: number | null;
  results: SourceAnalysisBatchItem[];
};

/** Retrieve a bounded user-selected set in one provider call, persist each immutable
 * snapshot before extraction, then analyze with at most two model calls concurrently.
 * A failed extraction never discards the already-persisted source snapshot.
 */
export async function analyzeSelectedSources(input: {
  request: unknown;
  contentProvider: ContentProvider;
  sourceStore: SourceStore;
  sourceAnalyzer: SourceAnalyzer;
  signal?: AbortSignal;
}): Promise<SourceAnalysisBatchResponse> {
  const request = SourceAnalysisBatchRequestSchema.parse(input.request);
  const urls = request.sources.map(source => source.url);
  let retrieved;
  try {
    retrieved = await input.contentProvider.getContents({
      urls, maxCharacters: request.maxCharacters,
      ...(input.signal ? {signal:input.signal} : {}),
    });
  } catch {
    return {
      provider: input.contentProvider.name, requestId: null, costUsd: null,
      results: request.sources.map(source => ({url:source.url,title:source.title,status:"retrieval-failed"})),
    };
  }

  const results: SourceAnalysisBatchItem[] = [];
  const queue: Array<{index:number;capture:Capture;stored:boolean;reportedPublishedAt:string|null}> = [];
  for (const requested of request.sources) {
    const document = retrieved.documents.find(item => {
      try { return canonicalUrl(item.url) === canonicalUrl(requested.url); }
      catch { return false; }
    });
    if (!document?.text?.trim()) {
      results.push({url:requested.url,title:requested.title,status:"not-returned"});
      continue;
    }
    let capture: Capture;
    try {
      const source: PublicSource = {
        url: document.url, title: document.title?.trim() || requested.title, kind: requested.kind,
      };
      capture = createSourceVersionFromText(source, document.text, {captureMethod:"provider-extracted"});
    } catch {
      results.push({url:requested.url,title:requested.title,status:"retrieval-failed"});
      continue;
    }
    let saved: {created:boolean};
    try { saved = await input.sourceStore.save(capture); }
    catch {
      results.push({url:requested.url,title:requested.title,status:"persistence-failed"});
      continue;
    }
    const index = results.push({
      url:requested.url,title:capture.source.title,status:"cancelled",
      source:{
        sourceVersionId:capture.version.id,sourceId:capture.version.sourceId,title:capture.source.title,
        url:capture.source.url,contentCharacters:capture.version.content.length,
        acquiredAt:capture.version.acquiredAt,reportedPublishedAt:document.reportedPublishedAt,
        captureMethod:"provider-extracted",stored:saved.created,
      },
    })-1;
    queue.push({index,capture,stored:saved.created,reportedPublishedAt:document.reportedPublishedAt});
  }

  let next = 0;
  async function worker() {
    while (next < queue.length) {
      const item = queue[next++]!;
      if (input.signal?.aborted) { results[item.index] = {...results[item.index]!,status:"cancelled"}; continue; }
      try {
        const analyzed = await analyzeStoredCapture(item.capture,input.sourceAnalyzer,input.signal,item.stored,item.reportedPublishedAt);
        results[item.index] = {...results[item.index]!,status:"done",source:analyzed.source,extraction:analyzed.extraction};
      } catch {
        results[item.index] = {...results[item.index]!,status:input.signal?.aborted ? "cancelled" : "extraction-failed"};
      }
    }
  }
  await Promise.all(Array.from({length:Math.min(2,queue.length)},()=>worker()));
  return {
    provider:retrieved.provider,requestId:retrieved.requestId,costUsd:retrieved.costUsd,results,
  };
}
