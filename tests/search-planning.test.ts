import { describe, expect, test } from "bun:test";
import { groundSearchPlan, directSearchPlan } from "../src/search/planning";

describe("semantic search planning",()=>{
  const query="我想找USTC本科生暑期科研项目";
  test("always retains the original query and deduplicates complementary suggestions",()=>{
    const result=groundSearchPlan({query,confirmedRequirements:[]},{queries:[
      {query:"我想找USTC本科生暑期科研项目",purpose:"duplicate"},
      {query:"USTC undergraduate summer research official laboratory",purpose:"official labs"},
    ]});
    expect(result.strategy).toBe("model-expanded");
    expect(result.queries.map(q=>q.query)).toEqual([
      query,"USTC undergraduate summer research official laboratory",
    ]);
    expect(result.queries).toHaveLength(2);
  });
  test("uses the original natural-language query as a direct fallback",()=>{
    expect(directSearchPlan(query)).toEqual({strategy:"direct",queries:[{query,purpose:"用户原始描述"}],warnings:[]});
    const fallback=groundSearchPlan({query,confirmedRequirements:[]},{queries:[]});
    expect(fallback.strategy).toBe("direct");
    expect(fallback.queries).toHaveLength(1);
  });
  test("keeps the same planning contract across representative user goals",()=>{
    const scenarios=[
      "寻找USTC暑期科研机会",
      "比较校外暑期实习",
      "寻找大学生创新竞赛",
      "寻找适合新手的开源项目",
      "比较研究生课程和培养方案",
      "寻找校外短租房源",
    ];
    for(const goal of scenarios){
      const plan=groundSearchPlan({query:goal,confirmedRequirements:[]},{queries:[
        {query:goal+" 官方通知",purpose:"官方来源"},
      ]});
      expect(plan.queries[0]?.query).toBe(goal);
      expect(plan.queries[1]?.query).toBe(goal+" 官方通知");
      expect(plan.strategy).toBe("model-expanded");
    }
  });

  test("rejects inferred or malformed confirmed requirements",()=>{
    expect(()=>groundSearchPlan({query,confirmedRequirements:[{
      id:"x",description:"Only local",importance:"unresolved",origin:"inferred",
    }]},{queries:[]})).toThrow();
    expect(()=>groundSearchPlan({query,confirmedRequirements:[]},{queries:[{query:"",purpose:"bad"}]})).toThrow();
    expect(()=>groundSearchPlan({query,confirmedRequirements:[]},{queries:Array.from({length:3},(_,i)=>({query:"query "+i,purpose:"angle"}))})).toThrow();
  });
});
