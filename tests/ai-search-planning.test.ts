import { expect, test } from "bun:test";
import { createLanguageModel } from "../src/ai/provider";
import { planSearchQueries } from "../src/ai/search-planning";

test("search planner uses AI SDK, preserves the original query and only receives confirmed requirements",async()=>{
  const query="我想找USTC本科生暑期科研项目";
  let called=false;
  const server=Bun.serve({hostname:"127.0.0.1",port:0,fetch:async req=>{
    expect(new URL(req.url).pathname).toBe("/v1/chat/completions");
    const body=await req.json() as {model:string;messages:unknown[]};
    expect(body.model).toBe("fixture-model");
    expect(JSON.stringify(body.messages)).toContain(query);
    expect(JSON.stringify(body.messages)).toContain("只考虑校内");
    expect(JSON.stringify(body.messages)).not.toContain("住宿要求还不确定");
    called=true;
    return Response.json({id:"fixture",object:"chat.completion",created:1,model:"fixture-model",
      choices:[{index:0,finish_reason:"stop",message:{role:"assistant",content:JSON.stringify({queries:[
        {query:"USTC undergraduate summer research official laboratory",purpose:"Find official lab pages"},
      ]})}}],
      usage:{prompt_tokens:100,completion_tokens:80,total_tokens:180}});
  }});
  try{
    const model=createLanguageModel({baseURL:server.url.href+"v1",apiKey:"test-only",modelId:"fixture-model"});
    const plan=await planSearchQueries(model,{query,confirmedRequirements:[
      {id:"r",description:"只考虑校内",importance:"hard",origin:"user"},
      {id:"u",description:"住宿要求还不确定",importance:"unresolved",origin:"user"},
    ]});
    expect(called).toBe(true);
    expect(plan.strategy).toBe("model-expanded");
    expect(plan.queries.map(q=>q.query)).toEqual([query,"USTC undergraduate summer research official laboratory"]);
  }finally{server.stop(true);}
});
