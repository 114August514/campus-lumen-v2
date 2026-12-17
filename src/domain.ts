import { z } from "zod";

const id = z.string().trim().min(1);
const text = z.string().trim().min(1);
const time = z.iso.datetime({ offset: true });

/** Data classification only. Authorization must be enforced by the storage/API layer. */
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
  // JavaScript UTF-16 code-unit offsets; exact substring, no normalization.
  start: z.number().int().nonnegative(),
  end: z.number().int().positive(),
  quote: z.string().min(1),
}).refine(e => e.start < e.end, "Evidence must have a nonempty range");

export const Claim = z.object({
  id, subjectId: id, statement: text,
  // Epistemic relation of this proposition to evidence, NOT its match to a user requirement.
  epistemic: z.enum(["supported", "refuted", "inferred", "unknown", "conflicting"]),
  // Normative force expressed by the source, independent of user preference/importance.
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

/** A proposed interpretation linking a user requirement to source-grounded claims.
 * Parsing this shape does not verify the semantic relationship or authorize exclusion.
 */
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

/** Verifies only that the quoted span exactly exists in this immutable source version.
 * It does NOT establish source authority, freshness, claim entailment, or assessment correctness.
 */
export function verifiesEvidence(e: Evidence, version: SourceVersion): boolean {
  return e.sourceVersionId === version.id && e.start >= 0 &&
    e.end > e.start && e.end <= version.content.length &&
    version.content.slice(e.start, e.end) === e.quote;
}
