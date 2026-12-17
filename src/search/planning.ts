import { z } from "zod";
import { Requirement } from "../domain";

export const SearchPlanRequestSchema = z.object({
  query: z.string().trim().min(2).max(4000),
  confirmedRequirements: z.array(Requirement.refine(r => r.origin === "user")).max(12).default([]),
}).strict();
export type SearchPlanRequest = z.infer<typeof SearchPlanRequestSchema>;

export const SearchPlanDraftSchema = z.object({
  queries: z.array(z.object({
    query: z.string().trim().min(2).max(500),
    purpose: z.string().trim().min(1).max(160),
  }).strict()).max(2),
}).strict();
export type SearchPlanDraft = z.infer<typeof SearchPlanDraftSchema>;

export const SearchPlanSchema = z.object({
  strategy:z.enum(["model-expanded","direct","direct-fallback"]),
  queries:z.array(z.object({query:z.string().trim().min(2).max(4000),purpose:z.string().trim().min(1).max(160)})).min(1).max(3),
  warnings:z.array(z.string().max(240)).max(5),
}).strict();
export type SearchPlanQuery = {query:string;purpose:string};
export type SearchPlan = z.infer<typeof SearchPlanSchema>;

/** Always search the user's original wording; model suggestions add coverage, never replace it. */
export function groundSearchPlan(input: SearchPlanRequest, value: unknown): SearchPlan {
  const request = SearchPlanRequestSchema.parse(input);
  const draft = SearchPlanDraftSchema.parse(value);
  const seen = new Set([request.query.toLocaleLowerCase()]);
  const expanded = draft.queries.flatMap(item => {
    const key = item.query.toLocaleLowerCase();
    if (seen.has(key)) return [];
    seen.add(key);
    return [{query:item.query,purpose:item.purpose}];
  });
  const queries = [{query:request.query,purpose:"用户原始描述"},...expanded].slice(0,3);
  return {
    strategy:queries.length > 1 ? "model-expanded" : "direct",
    queries,
    warnings:[],
  };
}

export function directSearchPlan(query:string):SearchPlan {
  return {strategy:"direct",queries:[{query,purpose:"用户原始描述"}],warnings:[]};
}
