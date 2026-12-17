import { afterEach, describe, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "../src/server/app";
import { FileSourceStore } from "../src/server/source-store";
import type { ContentProvider } from "../src/search/content-types";
import type { SourceAnalyzer } from "../src/server/source-analysis";

const urls=["https://example.org/first","https://example.org/second","https://example.org/third","https://example.org/fourth","https://example.org/fifth"];
const texts=[
  "Official notice. Students may apply for this program.",
  "Registration requires a team of three students.",
  "Applications close on 30 June.",
  "The program is open to all undergraduate students.",
  "The event will take place in August.",
];
let dirs:string[]=[];
afterEach(async()=>{await Promise.all(dirs.map(path=>rm(path,{recursive:true,force:true})));dirs=[];});
function request(selected=urls.slice(0,2)) {
  return {method:"POST",headers:{"content-type":"application/json"},
    body:JSON.stringify({sources:selected.map((url,i)=>({url,title:"Result "+(i+1),kind:"research"}))})};
}
function provider(options:Partial<ContentProvider>={}):ContentProvider {
  return {
    name:"fixture",
    getContents:async ({urls:requested})=>({
      provider:"fixture",requestId:"batch-1",costUsd:.02,
      documents:requested.map(url=>{const i=urls.indexOf(url);return {
        providerResultId:"doc-"+i,url,title:"Official "+i,reportedPublishedAt:"2026-12-01",
        author:"Publisher",text:texts[i]!,characterCount:texts[i]!.length,
      };}),
      unreturnedUrls:[],
    }),
    ...options,
  };
}
const analyzer:SourceAnalyzer=async source=>({
  sourceVersionId:source.id,textCoverage:"full",sourceCharacters:source.content.length,
  processedCharacters:source.content.length,proposals:[],
});

describe("batch selected-source acquisition",()=>{
  test("retrieves up to five selected sources once, snapshots each and returns results in selection order",async()=>{
    const dir=await mkdtemp(join(tmpdir(),"lumen-batch-"));dirs.push(dir);
    const store=new FileSourceStore(dir);
    let calls=0;
    const app=createApp({contentProvider:provider({getContents:async request=>{
      calls++;
      expect(request.urls).toEqual(urls.slice(0,2));
      expect(request.maxCharacters).toBe(16000);
      const result=await provider().getContents(request);
      return {...result,documents:[...result.documents].reverse()};
    }}),sourceStore:store,sourceAnalyzer:analyzer});
    const response=await app.request("/api/sources/analyze-batch",request());
    expect(response.status).toBe(200);
    const body=await response.json() as {provider:string;requestId:string;results:Array<{url:string;status:string;source:{sourceVersionId:string;title:string;reportedPublishedAt:string|null};extraction:{sourceVersionId:string}} >};
    expect(calls).toBe(1);
    expect(body.provider).toBe("fixture");
    expect(body.requestId).toBe("batch-1");
    expect(body.results.map(r=>r.url)).toEqual(urls.slice(0,2));
    expect(body.results.map(r=>r.status)).toEqual(["done","done"]);
    expect(body.results[0]?.source.title).toBe("Official 0");
    expect(body.results[0]?.source.reportedPublishedAt).toBe("2026-12-01");
    expect(body.results[0]?.extraction.sourceVersionId).toBe(body.results[0]?.source.sourceVersionId);
    expect(await store.list()).toHaveLength(2);
  });

  test("preserves a saved snapshot when model extraction fails for one source",async()=>{
    const dir=await mkdtemp(join(tmpdir(),"lumen-batch-"));dirs.push(dir);
    const store=new FileSourceStore(dir);
    const app=createApp({contentProvider:provider(),sourceStore:store,sourceAnalyzer:async source=>{
      if(source.origin===urls[1]) throw new Error("private provider detail");
      return analyzer(source,"",undefined);
    }});
    const response=await app.request("/api/sources/analyze-batch",request());
    expect(response.status).toBe(200);
    const body=await response.json() as {results:Array<{status:string;source?:{sourceVersionId:string};extraction?:unknown}>};
    expect(body.results.map(r=>r.status)).toEqual(["done","extraction-failed"]);
    expect(body.results[1]?.source?.sourceVersionId).toBeTruthy();
    expect(body.results[1]?.extraction).toBeUndefined();
    expect(await store.list()).toHaveLength(2);
  });

  test("isolates snapshot persistence failures without discarding other sources",async()=>{
    const dir=await mkdtemp(join(tmpdir(),"lumen-batch-"));dirs.push(dir);
    const store=new FileSourceStore(dir);
    const app=createApp({contentProvider:provider(),sourceStore:{
      save:async capture=>capture.version.origin===urls[1] ? Promise.reject(new Error("private disk detail")) : store.save(capture),
      get:versionId=>store.get(versionId),
    },sourceAnalyzer:analyzer});
    const response=await app.request("/api/sources/analyze-batch",request());
    expect(response.status).toBe(200);
    const body=await response.json() as {results:Array<{status:string}>};
    expect(body.results.map(r=>r.status)).toEqual(["done","persistence-failed"]);
    expect(await store.list()).toHaveLength(1);
  });

  test("keeps partial provider omissions visible and marks provider-wide failures per source",async()=>{
    const missing=provider({getContents:async ({urls:requested})=>({
      provider:"fixture",requestId:"partial",costUsd:null,
      documents:[],unreturnedUrls:requested,
    })});
    const app=createApp({contentProvider:missing,sourceStore:{save:async()=>({created:true}),get:async()=>null},sourceAnalyzer:analyzer});
    const response=await app.request("/api/sources/analyze-batch",request());
    expect((await response.json() as {results:Array<{status:string}>}).results.map(r=>r.status))
      .toEqual(["not-returned","not-returned"]);

    const failing=createApp({contentProvider:provider({getContents:async()=>{throw new Error("secret");}}),
      sourceStore:{save:async()=>({created:true}),get:async()=>null},sourceAnalyzer:analyzer});
    const failed=await failing.request("/api/sources/analyze-batch",request());
    expect((await failed.json() as {results:Array<{status:string}>}).results.map(r=>r.status))
      .toEqual(["retrieval-failed","retrieval-failed"]);
  });

  test("limits requests to five unique public HTTPS URLs and requires all adapters",async()=>{
    const app=createApp({contentProvider:provider(),sourceStore:{save:async()=>({created:true}),get:async()=>null},sourceAnalyzer:analyzer});
    expect((await app.request("/api/sources/analyze-batch",request(urls))).status).toBe(200);
    expect((await app.request("/api/sources/analyze-batch",request([...urls, "https://example.org/sixth"]))).status).toBe(400);
    expect((await app.request("/api/sources/analyze-batch",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({sources:[{url:urls[0],title:"A"},{url:urls[0],title:"Duplicate"}]}),
    })).status).toBe(400);
    expect((await app.request("/api/sources/analyze-batch",{
      method:"POST",headers:{"content-type":"application/json"},
      body:JSON.stringify({sources:[{url:"http://example.org",title:"Unsafe"}]}),
    })).status).toBe(400);
    const missing=createApp();
    expect((await missing.request("/api/sources/analyze-batch",request())).status).toBe(503);
  });

  test("bounds model extraction concurrency at two",async()=>{
    const dir=await mkdtemp(join(tmpdir(),"lumen-batch-"));dirs.push(dir);
    const store=new FileSourceStore(dir);
    const selected=urls;
    const app=createApp({contentProvider:provider(),sourceStore:store,sourceAnalyzer:async source=>{
      active++; peak=Math.max(peak,active);
      await new Promise(resolve=>setTimeout(resolve,5));
      active--;
      return analyzer(source,"",undefined);
    }});
    let active=0,peak=0;
    const response=await app.request("/api/sources/analyze-batch",request(selected));
    expect(response.status).toBe(200);
    expect(peak).toBeLessThanOrEqual(2);
    expect((await response.json() as {results:Array<{status:string}>}).results.every(r=>r.status==="done")).toBe(true);
  });
});
