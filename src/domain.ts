import { z } from "zod";

const id = z.string().trim().min(1);
const text = z.string().trim().min(1);
const time = z.iso.datetime({ offset: true });
export const AccessScope = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("public") }),
  z.object({ kind: z.literal("private"), ownerId: id }),
]);
export const SourceVersion = z.object({
  id, sourceId: id, scope: AccessScope, origin: text,
  acquiredAt: time, publishedAt: time.nullable(), content: z.string(),
});
export const Evidence = z.object({
  sourceVersionId: id,
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  quote: z.string().min(1),
}).refine(e => e.start < e.end, "Evidence must have a nonempty range");
export const Claim = z.object({
  id, subjectId: id, statement: text,
  epistemic: z.enum(["supported", "refuted", "inferred", "unknown", "conflicting"]),
  modality: z.enum(["required", "preferred", "possible", "descriptive"]),
  temporal: z.enum(["current", "historical", "unknown"]),
  evidence: z.array(Evidence),
}).superRefine((c, ctx) => {
  if (["supported", "refuted", "conflicting"].includes(c.epistemic) && !c.evidence.length)
    ctx.addIssue({ code: "custom", message: "Evidence required for a factual assessment", path: ["evidence"] });
});
export const Entity = z.object({ id, kind: text, name: text });
export const Opportunity = z.object({
  id, title: text, kind: text, entityIds: z.array(id), claimIds: z.array(id),
});
export const Requirement = z.object({
  id, description: text, importance: z.enum(["hard", "soft", "unresolved"]),
  origin: z.enum(["user", "inferred"]),
}).refine(r => r.origin !== "inferred" || r.importance === "unresolved",
  "Inferred requirements must remain unresolved until confirmed");
export const Assessment = z.object({
  requirementId: id, status: z.enum(["met", "violated", "unknown", "conflicting"]),
  reason: text, claimIds: z.array(id),
}).superRefine((a, ctx) => {
  if (a.status !== "unknown" && !a.claimIds.length)
    ctx.addIssue({ code: "custom", message: "Non-unknown assessments require claims", path: ["claimIds"] });
});

export type SourceVersion = z.infer<typeof SourceVersion>;
export type Evidence = z.infer<typeof Evidence>;
export type Claim = z.infer<typeof Claim>;
export type Requirement = z.infer<typeof Requirement>;
export type Assessment = z.infer<typeof Assessment>;

export function verifiesEvidence(e: Evidence, version: SourceVersion): boolean {
  // String offsets are UTF-16 code units; no normalization is performed.
  return e.sourceVersionId === version.id && e.start >= 0 &&
    e.end > e.start && e.end <= version.content.length &&
    version.content.slice(e.start, e.end) === e.quote;
}

/** A deterministic grouping of already-evaluated conditions, not a semantic matcher.
 * Historical, inferred, conflicting or unverified evidence must not establish a hard exclusion.
 */
export function groupCandidate(
  requirements: readonly Requirement[],
  assessments: readonly Assessment[],
  claims: readonly Claim[],
  versions: readonly SourceVersion[],
): "priority" | "needs-verification" | "alternative" | "excluded" {
  const byClaim = new Map(claims.map(c => [c.id, c]));
  const byVersion = new Map(versions.map(v => [v.id, v]));
  let unresolved = false;
  let preferenceMismatch = false;
  for (const requirement of requirements) {
    if (requirement.importance === "unresolved") continue;
    const matches = assessments.filter(a => a.requirementId === requirement.id);
    const a = matches.length === 1 ? matches[0] : undefined;
    const reliable = !!a?.claimIds.length && a.claimIds.every(claimId => {
      const c = byClaim.get(claimId);
      return !!c && (c.epistemic === "supported" || c.epistemic === "refuted") &&
        c.temporal === "current" && c.evidence.length > 0 &&
        c.evidence.every(e => {
          const v = byVersion.get(e.sourceVersionId);
          return !!v && verifiesEvidence(e, v);
        });
    });
    if (!a || !reliable || a.status === "unknown" || a.status === "conflicting") {
      unresolved = true;
    } else if (a.status === "violated") {
      if (requirement.importance === "hard") {
        // A preference expressed by the opportunity cannot be made a mandatory exclusion.
        if (a.claimIds.every(cid => byClaim.get(cid)?.modality === "required"))
          return "excluded";
        unresolved = true;
      } else preferenceMismatch = true;
    }
  }
  return unresolved ? "needs-verification" : preferenceMismatch ? "alternative" : "priority";
}
