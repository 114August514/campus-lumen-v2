import { z } from "zod";
import { Evidence, Requirement, type SourceVersion, verifiesEvidence } from "./domain";

const versionId = z.string().regex(/^[a-f0-9]{64}$/u);
const status = z.enum(["met", "violated", "unknown", "conflicting"]);
export const ComparisonRequest = z.object({
  versionId,
  requirements: z.array(Requirement.refine(r => r.origin === "user" && r.description.length <= 500)).min(1).max(12),
}).strict().refine(r => new Set(r.requirements.map(x => x.id)).size === r.requirements.length, "Duplicate requirement id");
export type ComparisonRequest = z.infer<typeof ComparisonRequest>;

export const AssessmentDrafts = z.object({ assessments: z.array(z.object({
  requirementId: z.string().min(1).max(200),
  status,
  reason: z.string().trim().min(1).max(500),
  quotes: z.array(z.string().min(1).max(800)).max(3),
})).max(12) });
const AssessmentRow = z.object({
  requirement: Requirement,
  status,
  reason: z.string(),
  evidence: z.array(Evidence),
});
export const CandidateSource = z.object({
  versionId, title: z.string(), url: z.string().url(), acquiredAt: z.iso.datetime({offset:true}),
});
export type CandidateSource = z.infer<typeof CandidateSource>;
export const CandidateComparison = z.object({
  source: CandidateSource,
  textCoverage: z.enum(["full", "partial"]),
  assessments: z.array(AssessmentRow),
});
export type CandidateComparison = z.infer<typeof CandidateComparison>;
export const ComparisonSources = z.object({ sources: z.array(CandidateSource) });

/** Match proposals are not verified claims. Every missing/ungrounded judgment remains unknown. */
export function groundAssessments(source: SourceVersion, requirements: ComparisonRequest["requirements"], value: unknown, processedCharacters: number) {
  const drafts = AssessmentDrafts.parse(value).assessments;
  const visible = source.content.slice(0, processedCharacters);
  return requirements.map(requirement => {
    const unknown = (reason: string) => ({ requirement, status: "unknown" as const, reason, evidence: [] });
    if (requirement.importance === "unresolved") return unknown("用户尚未确定此条件，不作符合性判断。");
    const matches = drafts.filter(d => d.requirementId === requirement.id);
    if (matches.length !== 1) return unknown("模型未提供唯一评估。");
    const draft = matches[0]!;
    if (draft.status === "unknown") return unknown("现有资料不足以判断；需要进一步核验。");
    const evidence = [...new Set(draft.quotes)].flatMap(quote => {
      const start = visible.indexOf(quote);
      if (start < 0) return [];
      const span = { sourceVersionId: source.id, start, end: start + quote.length, quote };
      return verifiesEvidence(span, source) ? [span] : [];
    });
    if (!evidence.length || evidence.length !== new Set(draft.quotes).size || (draft.status === "conflicting" && evidence.length < 2))
      return unknown("未能定位完整的原文依据；保留未知。");
    return { requirement, status: draft.status, reason: draft.reason, evidence };
  });
}
