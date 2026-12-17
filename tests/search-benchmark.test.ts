import { expect, test } from "bun:test";
import { compareSearchRuns } from "../src/search/benchmark";
import type { SearchDiscoveryResponse } from "../src/server/search-discovery";

function run(urls:string[]):SearchDiscoveryResponse {
  return {
    provider:"fixture",requestIds:["r"],strategy:"direct",
    queries:[{query:"public opportunity",purpose:"original"}],
    searchTimeMs:100,resolvedSearchTypes:["neural"],costUsd:.01,warnings:[],notices:[],
    results:urls.map((url,index)=>({
      rank:index+1,providerResultId:"id-"+index,url,title:"Result "+index,publishedAt:null,
      author:null,providerScore:.9,highlights:[],matchedQueries:["public opportunity"],providerRanks:[index+1],
    })),
  };
}
test("benchmark reports URL overlap and new domains without inventing relevance scores",()=>{
  const direct=run(["https://www.ustc.edu.cn/a","https://lab.example.org/shared#top","https://example.net/old"]);
  const expanded=run(["https://lab.example.org/shared","https://official.example.com/new"]);
  const comparison=compareSearchRuns(direct,expanded);
  expect(comparison).toMatchObject({
    directCount:3,expandedCount:2,overlapCount:1,directOnlyCount:2,expandedOnlyCount:1,
    overlapRatio:.25,directDomains:["example.net","lab.example.org","ustc.edu.cn"],
    expandedDomains:["lab.example.org","official.example.com"],newDomains:["official.example.com"],
  });
  expect(comparison.expandedOnly.map(item=>item.url)).toEqual(["https://official.example.com/new"]);
  expect("relevanceScore" in comparison).toBe(false);
});
