import { mkdir, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { configuredModel } from "../src/ai/provider";
import { planSearchQueries } from "../src/ai/search-planning";
import { exaSearchProviderFromEnv } from "../src/search/exa-provider";
import { discoverPublicSources } from "../src/server/search-discovery";
import { compareSearchRuns } from "../src/search/benchmark";
import type { Requirement } from "../src/domain";

type Scenario={id:string;query:string;confirmedRequirements:Requirement[]};
const scenarios:Scenario[]=[
 {id:"ustc-summer-research",query:"中国科学技术大学 2027 本科生 暑期科研 招募 官方通知",confirmedRequirements:[
  {id:"r1",description:"项目允许本科生申请",importance:"hard",origin:"user"},
  {id:"r2",description:"优先学校实验室或导师发布",importance:"soft",origin:"user"},
 ]},
 {id:"ustc-internship",query:"中国科学技术大学 2027 学生 暑期实习 科研实习 官方招聘",confirmedRequirements:[
  {id:"r1",description:"面向在校学生",importance:"hard",origin:"user"},
 ]},
 {id:"student-competition",query:"2027 中国大学生创新竞赛 本科生 报名 官方通知",confirmedRequirements:[
  {id:"r1",description:"允许本科生参赛",importance:"hard",origin:"user"},
 ]},
 {id:"open-source-program",query:"2027 大学生开源软件项目 学生参与 官方招募",confirmedRequirements:[
  {id:"r1",description:"适合学生参与",importance:"soft",origin:"user"},
 ]},
 {id:"course-training",query:"中国科学技术大学 2027 暑期课程 培训项目 官方报名",confirmedRequirements:[
  {id:"r1",description:"面向本科生",importance:"soft",origin:"user"},
 ]},
 {id:"campus-housing",query:"中国科学技术大学 周边 近期 校外学生租房 房源 信息",confirmedRequirements:[
  {id:"r1",description:"住宿是否提供尚不确定",importance:"unresolved",origin:"user"},
 ]},
];
const args=process.argv.slice(2);
const all=args.includes("--all");
const selected=args.find(value=>value.startsWith("--scenario="))?.slice("--scenario=".length);
const outputArg=args.findIndex(value=>value==="--output");
const outputPath=resolve(outputArg>=0?args[outputArg+1]??"/tmp/campus-lumen-search-planning-benchmark.json":"/tmp/campus-lumen-search-planning-benchmark.json");
const chosen=selected?scenarios.filter(item=>item.id===selected):all?scenarios:scenarios.slice(0,2);
if(!chosen.length) throw new Error("No matching scenario. Use --all or a valid --scenario=<id>.");
if(!process.env.EXA_API_KEY?.trim()) throw new Error("Set EXA_API_KEY in the local environment before running the live benchmark.");
if(!process.env.CAMPUS_LUMEN_LLM_API_KEY?.trim()) throw new Error("Set an authorized CAMPUS_LUMEN_LLM_API_KEY in the local environment; do not paste it into chat.");
const {model,modelId}=configuredModel();
const provider=exaSearchProviderFromEnv();
const output=[];
for(const scenario of chosen){
 const request={query:scenario.query,confirmedRequirements:scenario.confirmedRequirements,limit:5,timeoutMs:15_000};
 const planningStarted=Date.now();
 const plan=await planSearchQueries(model,{query:scenario.query,confirmedRequirements:scenario.confirmedRequirements});
 const plannerMs=Date.now()-planningStarted;
 const direct=await discoverPublicSources({request,provider});
 const expanded=await discoverPublicSources({request,provider,planner:async()=>plan});
 output.push({
  scenario:{id:scenario.id,query:scenario.query,confirmedRequirements:scenario.confirmedRequirements},
  planner:{strategy:plan.strategy,queries:plan.queries,latencyMs:plannerMs},
  direct,expanded,
  comparison:compareSearchRuns(direct,expanded),
  manualReview:{
   direct:direct.results.map(result=>({url:result.url,title:result.title,primarySource:null,relevant:null,freshness:null,duplicateOf:null,notes:""})),
   expanded:expanded.results.map(result=>({url:result.url,title:result.title,primarySource:null,relevant:null,freshness:null,duplicateOf:null,notes:""})),
  },
 });
 console.log(scenario.id+": direct="+direct.results.length+", expanded="+expanded.results.length+
  ", added="+output.at(-1)!.comparison.expandedOnlyCount+", planner="+plan.strategy);
}
const report={format:"campus-lumen-search-planning-benchmark-v1",generatedAt:new Date().toISOString(),
 provider:provider.name,model:modelId,scenarioCount:output.length,results:output,
 interpretation:"Discovery-set comparison only. No relevance, authority, freshness or eligibility is automatically scored. Fill manualReview before drawing conclusions. Search cost excludes model-planning cost."};
await mkdir(dirname(outputPath),{recursive:true});
await writeFile(outputPath,JSON.stringify(report,null,2),"utf8");
console.log("Benchmark report written to "+outputPath);
