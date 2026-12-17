import type { SearchDiscoveryResponse, DiscoverySearchResult } from "../server/search-discovery";

function canonical(value:string):string {
  try { const url=new URL(value);url.hash="";return url.href; }
  catch { return value; }
}
function domain(value:string):string {
  try { return new URL(value).hostname.toLowerCase().replace(/^www\./u,""); }
  catch { return "invalid"; }
}

export type SearchRunComparison = {
  directCount:number;
  expandedCount:number;
  overlapCount:number;
  directOnlyCount:number;
  expandedOnlyCount:number;
  overlapRatio:number|null;
  directDomains:string[];
  expandedDomains:string[];
  newDomains:string[];
  expandedOnly:DiscoverySearchResult[];
  directOnly:DiscoverySearchResult[];
};

/** Descriptive set comparison only; it deliberately does not infer relevance or rank quality. */
export function compareSearchRuns(direct:SearchDiscoveryResponse,expanded:SearchDiscoveryResponse):SearchRunComparison {
  const directByUrl=new Map(direct.results.map(item=>[canonical(item.url),item]));
  const expandedByUrl=new Map(expanded.results.map(item=>[canonical(item.url),item]));
  const overlap=[...directByUrl.keys()].filter(url=>expandedByUrl.has(url));
  const directOnly=[...directByUrl].filter(([url])=>!expandedByUrl.has(url)).map(([,item])=>item);
  const expandedOnly=[...expandedByUrl].filter(([url])=>!directByUrl.has(url)).map(([,item])=>item);
  const directDomains=[...new Set(direct.results.map(item=>domain(item.url)))].sort();
  const expandedDomains=[...new Set(expanded.results.map(item=>domain(item.url)))].sort();
  const union= new Set([...directByUrl.keys(),...expandedByUrl.keys()]).size;
  return {
    directCount:direct.results.length,expandedCount:expanded.results.length,
    overlapCount:overlap.length,directOnlyCount:directOnly.length,expandedOnlyCount:expandedOnly.length,
    overlapRatio:union ? overlap.length/union : null,
    directDomains,expandedDomains,
    newDomains:expandedDomains.filter(value=>!directDomains.includes(value)),
    expandedOnly,directOnly,
  };
}
