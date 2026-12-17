import { expect, test } from "bun:test";
import { createCheckpoint, restoreCheckpoint } from "../src/workspace-checkpoint";
import type { Requirement } from "../src/domain";

const condition: Requirement = {id:"r",description:"允许个人参加",importance:"hard",origin:"user"};
const source = {versionId:"a".repeat(64),title:"公开来源",url:"https://example.org/notice",acquiredAt:"2026-12-17T00:00:00Z"};
const second = {...source,versionId:"b".repeat(64)};
const requirement = {text:"找活动",proposal:null,confirmed:[condition],manual:"",answers:{}};
const comparison = {sources:[source,second],selected:[source.versionId,second.versionId],evaluatedRequirements:[condition],results:[
  {source,state:"done" as const,comparison:{source,textCoverage:"full" as const,assessments:[{requirement:condition,status:"unknown" as const,reason:"待查证",evidence:[]}]}},
  {source:second,state:"pending" as const}
]};
test("checkpoint preserves completed assessments and treats outstanding requests as interrupted",()=>{
  const saved=createCheckpoint(requirement,comparison,"2026-12-17T00:00:00Z");
  expect(saved.comparison.results.map(r=>r.state)).toEqual(["done","cancelled"]);
  expect(saved.comparison.results[0]?.comparison).toEqual(comparison.results[0]?.comparison);
  expect(restoreCheckpoint(JSON.parse(JSON.stringify(saved)))).toEqual(saved);
  expect(comparison.results[1]?.state).toBe("pending");
});
test("checkpoint rejects unsupported formats, inferred confirmed conditions, and mismatched assessment criteria",()=>{
  const saved=createCheckpoint(requirement,comparison);
  expect(()=>restoreCheckpoint({...saved,format:"future-version"})).toThrow();
  expect(()=>createCheckpoint({...requirement,confirmed:[{...condition,origin:"inferred",importance:"unresolved"}]},comparison)).toThrow();
  expect(()=>createCheckpoint(requirement,{...comparison,evaluatedRequirements:[{...condition,description:"different"}]})).toThrow();
  expect(()=>restoreCheckpoint({...saved,comparison:{...saved.comparison,results:[{source,state:"done"}]}})).toThrow();
});
