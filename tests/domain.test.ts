import { describe, expect, test } from "bun:test";
import { Assessment, Claim, Evidence, Opportunity, Requirement, SourceVersion, verifiesEvidence } from "../src/domain";

// Synthetic regression fixtures only. These are not live opportunities or an authoritative benchmark.
const cases = [
  { kind: "research", title: "Synthetic lab research", quote: "本科生均可申请", requirement: "accepts undergraduates" },
  { kind: "internship", title: "Synthetic remote internship", quote: "Remote work is permitted.", requirement: "remote work permitted" },
  { kind: "competition", title: "Synthetic competition", quote: "跨专业组队不限", requirement: "cross-major teams permitted" },
  { kind: "open-source", title: "Synthetic open-ended alternative", quote: "No prior experience required.", requirement: "no experience prerequisite" },
] as const;

for (const c of cases) {
  describe(c.kind, () => {
    const version = SourceVersion.parse({
      id: "v", sourceId: "s", scope: { kind: "public" }, origin: "synthetic-fixture",
      acquiredAt: "2026-01-01T00:00:00Z", publishedAt: null, content: c.quote,
    });
    const evidence = Evidence.parse({
      sourceVersionId: version.id, start: 0, end: c.quote.length, quote: c.quote,
    });
    const claim = Claim.parse({
      id: "c", subjectId: "o", statement: c.quote, epistemic: "supported",
      modality: "possible", temporal: "current", evidence: [evidence],
    });
    const requirement = Requirement.parse({
      id: "r", description: c.requirement, importance: "hard", origin: "user",
    });

    test("same generic contract across different opportunity kinds", () => {
      expect(Opportunity.parse({
        id: "o", title: c.title, kind: c.kind, entityIds: [], claimIds: ["c"],
      }).kind).toBe(c.kind);
      expect(Claim.parse(claim).epistemic).toBe("supported");
      expect(Requirement.parse(requirement).importance).toBe("hard");
    });

    test("evidence points to an exact immutable source span", () => {
      expect(verifiesEvidence(evidence, version)).toBe(true);
      expect(verifiesEvidence({ ...evidence, quote: "not the source text" }, version)).toBe(false);
      expect(verifiesEvidence({ ...evidence, start: 1 }, version)).toBe(false);
      expect(verifiesEvidence({ ...evidence, sourceVersionId: "another-version" }, version)).toBe(false);
    });

    test("assessment is a typed proposal, not an automatic exclusion rule", () => {
      expect(Assessment.safeParse({
        requirementId: "r", status: "met", reason: "synthetic proposal", claimIds: ["c"],
      }).success).toBe(true);
      expect(Assessment.safeParse({
        requirementId: "r", status: "unknown", reason: "not enough information", claimIds: [],
      }).success).toBe(true);
      expect(Assessment.safeParse({
        requirementId: "r", status: "violated", reason: "unsupported", claimIds: [],
      }).success).toBe(false);
    });
  });
}

test("unconfirmed inference cannot silently become a hard constraint", () => {
  expect(Requirement.safeParse({
    id: "r", description: "location", importance: "hard", origin: "inferred",
  }).success).toBe(false);
});

test("a refuted proposition is not the same as a requirement being violated", () => {
  const source = SourceVersion.parse({
    id: "v", sourceId: "s", scope: { kind: "public" }, origin: "synthetic",
    acquiredAt: "2026-01-01T00:00:00Z", publishedAt: null, content: "Only graduate students may apply.",
  });
  const quote = "Only graduate students may apply.";
  const evidence = Evidence.parse({ sourceVersionId: "v", start: 0, end: quote.length, quote });
  const supportedSourceClaim = Claim.safeParse({
    id: "c", subjectId: "o", statement: quote, epistemic: "supported",
    modality: "required", temporal: "current", evidence: [evidence],
  });
  const refutedDifferentProposition = Claim.safeParse({
    id: "c2", subjectId: "o", statement: "Undergraduates may apply.", epistemic: "refuted",
    modality: "possible", temporal: "current", evidence: [evidence],
  });
  expect(supportedSourceClaim.success).toBe(true);
  expect(refutedDifferentProposition.success).toBe(true);
  // A later assessment policy must reason over the proposition and user requirement explicitly.
  // Schema validation alone does not turn either claim into an eligibility decision.
});

test("unsupported factual claims and assessments are rejected", () => {
  expect(Claim.safeParse({
    id: "c", subjectId: "o", statement: "eligible", epistemic: "supported",
    modality: "required", temporal: "current", evidence: [],
  }).success).toBe(false);
  expect(Assessment.safeParse({
    requirementId: "r", status: "met", reason: "guess", claimIds: [],
  }).success).toBe(false);
});
