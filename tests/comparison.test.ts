import { expect, test } from "bun:test";
import { createSourceVersionFromText } from "../src/acquisition";
import { AssessmentDrafts, ComparisonRequest, groundAssessments } from "../src/comparison";
import { createApp } from "../src/server/app";
import { assessCandidate } from "../src/ai/comparison";
import { createLanguageModel } from "../src/ai/provider";
import type { Requirement } from "../src/domain";

const capture = createSourceVersionFromText({url:"https://example.org/research",title:"Research fixture",kind:"research"}, "Undergraduates may apply. Applications close in June. Work is on campus.");
const requirements: Requirement[] = [
  {id:"eligibility",description:"本科生可以申请",importance:"hard",origin:"user"},
  {id:"remote",description:"必须线上",importance:"hard",origin:"user"},
  {id:"finish",description:"七月结束",importance:"soft",origin:"user"},
  {id:"duration",description:"投入时长",importance:"unresolved",origin:"user"},
];
const drafts = {assessments:[
  {requirementId:"eligibility",status:"met",reason:"本科生可申请",quotes:["Undergraduates may apply."]},
  {requirementId:"remote",status:"violated",reason:"要求现场",quotes:["Work is on campus."]},
  {requirementId:"finish",status:"met",reason:"七月结束",quotes:["Ends in July."]},
  {requirementId:"duration",status:"met",reason:"不应判断未确定条件",quotes:["Work is on campus."]},
]};
const req = {versionId:capture.version.id, requirements};
const localSources = {list:async()=>[capture],get:async(id:string)=>id===capture.version.id?capture:null};
const request = (body:unknown) => ({method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify(body)});

test("retains all user conditions and grounds only exact quotes",()=>{
  const rows=groundAssessments(capture.version,requirements,drafts,capture.version.content.length);
  expect(rows.map(r=>r.status)).toEqual(["met","violated","unknown","unknown"]);
  expect(rows[0]?.evidence[0]).toMatchObject({sourceVersionId:capture.version.id,start:0,end:25,quote:"Undergraduates may apply."});
  expect(rows[2]?.evidence).toEqual([]);
});
test("missing, duplicate, conflicting without two distinct quotes, and out-of-window evidence remain unknown",()=>{
  const rows=groundAssessments(capture.version,requirements,{assessments:[
    drafts.assessments[0],drafts.assessments[0],
    {requirementId:"remote",status:"conflicting",reason:"conflict",quotes:["Work is on campus.","Work is on campus."]},
    {requirementId:"finish",status:"met",reason:"out of scope",quotes:["Work is on campus."]},
  ]},24);
  expect(rows.every(r=>r.status==="unknown")).toBe(true);
});
test("rejects inferred or duplicate requirements and arbitrary version paths",()=>{
  expect(ComparisonRequest.safeParse({...req,requirements:[{...requirements[0],origin:"inferred"}]}).success).toBe(false);
  expect(ComparisonRequest.safeParse({...req,requirements:[requirements[0],requirements[0]]}).success).toBe(false);
  expect(ComparisonRequest.safeParse({...req,versionId:"../secret"}).success).toBe(false);
});
test("API compares stored public sources only; model absence and errors remain explicit",async()=>{
  const app=createApp({localSources,candidateAnalyzer:async()=>drafts});
  expect(await (await app.request("/api/comparison/sources")).json()).toMatchObject({sources:[{versionId:capture.version.id}]});
  const result=await app.request("/api/comparison/assess",request(req));
  expect(result.status).toBe(200);
  expect(await result.json()).toMatchObject({source:{versionId:capture.version.id},assessments:[{status:"met"},{status:"violated"},{status:"unknown"},{status:"unknown"}]});
  expect((await app.request("/api/comparison/assess",request({...req,versionId:"a".repeat(64)}))).status).toBe(404);
  expect((await createApp({localSources}).request("/api/comparison/assess",request(req))).status).toBe(503);
  const failed=await createApp({localSources,candidateAnalyzer:async()=>{throw new Error("private key")}}).request("/api/comparison/assess",request(req));
  expect(failed.status).toBe(502);
  expect(await failed.text()).not.toContain("private key");
});
test("AI SDK assessment passes exact snapshot and confirmed conditions through a real loopback protocol fixture",async()=>{
  let called=false;
  const server=Bun.serve({hostname:"127.0.0.1",port:0,fetch:async r=>{
    const body=await r.json() as {messages:unknown[]};
    expect(JSON.stringify(body.messages)).toContain("Undergraduates may apply.");
    expect(JSON.stringify(body.messages)).toContain("本科生可以申请");
    called=true;
    return Response.json({id:"fixture",object:"chat.completion",created:1,model:"fixture-model",choices:[{index:0,finish_reason:"stop",message:{role:"assistant",content:JSON.stringify(drafts)}}],usage:{prompt_tokens:100,completion_tokens:80,total_tokens:180}});
  }});
  try {
    const model=createLanguageModel({baseURL:server.url.href+"v1",apiKey:"test-only",modelId:"fixture-model"});
    const result=await assessCandidate(model,capture.version,requirements);
    expect(called).toBe(true);
    expect(result).toEqual(AssessmentDrafts.parse(drafts));
  } finally {server.stop(true);}
});
