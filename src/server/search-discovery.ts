import { z } from "zod";
import { Requirement } from "../domain";
import type { SearchProvider, SearchProviderResponse, SearchProviderResult } from "../search/types";
import { SearchPlanSchema, SearchPlanRequestSchema, directSearchPlan, type SearchPlan } from "../search/planning";

export const SearchDiscoveryRequestSchema = SearchPlanRequestSchema.extend({
  limit:z.number().int().min(1).max(10).default(8),
  timeoutMs:z.number().int().min(1000).max(30_000).default(15_000),
}).strict();

export type SearchPlanner = (
  input:{query:string;confirmedRequirements:z.infer<typeof Requirement>[]},
  signal?:AbortSignal,
)=>Promise<SearchPlan>;

export type DiscoverySearchResult = SearchProviderResult & {
  /** Queries that independently surfaced this URL; not a relevance score. */
  matchedQueries:string[];
  providerRanks:number[];
};
export type SearchDiscoveryResponse = {
  provider:string;
  requestIds:string[];
  strategy:SearchPlan["strategy"];
  queries:SearchPlan["queries"];
  searchTimeMs:number;
  resolvedSearchTypes:string[];
  costUsd:number|null;
  warnings:string[];
  notices:string[];
  results:DiscoverySearchResult[];
};

function canonicalUrl(value:string):string {
  try { const url=new URL(value);url.hash="";return url.href; }
  catch { return value; }
}

function normalizedPlan(query:string,plan:SearchPlan):SearchPlan {
  const seen=new Set<string>();
  const queries=plan.queries.filter(item=>{
    const key=item.query.trim().toLocaleLowerCase();
    if(seen.has(key)) return false;
    seen.add(key);return true;
  });
  if(!queries.some(item=>item.query.trim().toLocaleLowerCase()===query.trim().toLocaleLowerCase())) {
    queries.unshift({query,purpose:"用户原始描述"});
  }
  const bounded=queries.slice(0,3);
  const strategy=plan.strategy==="direct-fallback" ? "direct-fallback" : bounded.length>1 ? "model-expanded" : "direct";
  return {...plan,strategy,queries:bounded};
}

/** Search the original wording plus at most two model-proposed complementary queries.
 * At most two provider calls run concurrently. Duplicates are merged by canonical URL;
 * provider ranks are retained per query and never averaged into a synthetic score.
 */
export async function discoverPublicSources(input:{
  request:unknown;
  provider:SearchProvider;
  planner?:SearchPlanner;
  signal?:AbortSignal;
}):Promise<SearchDiscoveryResponse> {
  const request=SearchDiscoveryRequestSchema.parse(input.request);
  const started=Date.now();
  let plan=directSearchPlan(request.query);
  if(input.planner) {
    try {
      const candidate=await input.planner({
        query:request.query,
        confirmedRequirements:request.confirmedRequirements.filter(r=>r.importance!=="unresolved"),
      },input.signal);
      const parsed=SearchPlanSchema.safeParse(candidate);
      if(!parsed.success) throw new Error("Invalid search plan");
      plan=normalizedPlan(request.query,parsed.data);
    } catch {
      plan={...directSearchPlan(request.query),strategy:"direct-fallback",warnings:["查询规划未完成，已使用原始描述搜索。"]};
    }
  }

  const perQueryLimit=Math.min(10,Math.max(1,Math.ceil(request.limit/plan.queries.length)));
  const outcomes:Array<{query:string;response?:SearchProviderResponse;failed?:boolean}>=new Array(plan.queries.length);
  let next=0;
  async function worker() {
    while(next<plan.queries.length) {
      const index=next++;
      const query=plan.queries[index]!;
      try {
        const response=await input.provider.search({
          query:query.query,
          objective:"Find relevant public primary-source pages. Prefer official universities, laboratories, employers and organizers. Return source pages and supporting snippets, not a synthesized answer.",
          limit:perQueryLimit,timeoutMs:request.timeoutMs,
          ...(input.signal?{signal:input.signal}:{}),
        });
        outcomes[index]={query:query.query,response};
      } catch {
        outcomes[index]={query:query.query,failed:true};
      }
    }
  }
  await Promise.all(Array.from({length:Math.min(2,plan.queries.length)},()=>worker()));
  const successful=outcomes.filter((item):item is {query:string;response:SearchProviderResponse}=>Boolean(item.response));
  if(!successful.length) throw new Error("All search queries failed");

  const merged=new Map<string,{result:SearchProviderResult;matchedQueries:string[];providerRanks:number[]}>();
  const warnings=[...plan.warnings];
  const notices:string[]=[];
  for(const outcome of outcomes) {
    if(!outcome.response) {
      warnings.push("有一条补充查询未完成："+outcome.query);
      continue;
    }
    for(const warning of outcome.response.warnings) warnings.push(warning);
    for(const notice of outcome.response.notices) notices.push(notice);
    for(const result of outcome.response.results) {
      const key=canonicalUrl(result.url);
      const existing=merged.get(key);
      if(existing) {
        if(!existing.matchedQueries.includes(outcome.query)) existing.matchedQueries.push(outcome.query);
        existing.providerRanks.push(result.rank);
      } else {
        merged.set(key,{result,matchedQueries:[outcome.query],providerRanks:[result.rank]});
      }
    }
  }
  const results=[...merged.values()].slice(0,request.limit).map((item,index)=>({
    ...item.result,rank:index+1,matchedQueries:item.matchedQueries,providerRanks:item.providerRanks,
  }));
  const costs=successful.map(item=>item.response.costUsd);
  return {
    provider:input.provider.name,
    requestIds:successful.map(item=>item.response.requestId),
    strategy:plan.strategy,queries:plan.queries,
    searchTimeMs:Date.now()-started,
    resolvedSearchTypes:[...new Set(successful.map(item=>item.response.resolvedSearchType).filter((v):v is string=>Boolean(v)))],
    costUsd:costs.every((v):v is number=>v!==null) ? costs.reduce((sum,value)=>sum+value,0) : null,
    warnings:[...new Set(warnings)],notices:[...new Set(notices)],results,
  };
}
