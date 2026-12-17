import { describe, expect, test } from "bun:test";
import { Assessment, Claim, Evidence, Opportunity, Requirement, SourceVersion, groupCandidate, verifiesEvidence } from "../src/domain";

// Synthetic regression fixtures. Not real opportunities or independently verified benchmark data.
const cases = [
  { kind: "research", title: "Synthetic lab research", quote: "本科生均可申请", requirement: "accepts undergraduates" },
  { kind: "internship", title: "Synthetic remote internship", quote: "Remote work is permitted.", requirement: "remote work permitted" },
  { kind: "competition", title: "Synthetic competition", quote: "跨专业组队不限", requirement: "cross-major teams permitted" },
  { kind: "open-source", title: "Synthetic open-ended alternative", quote: "No prior experience required.", requirement: "no experience prerequisite" },
] as const;

for (const c of cases) {
  describe(c.kind, () => {
    const version = SourceVersion.parse({ id: "v", sourceId: "s", scope: { kind: "public" }, origin: "synthetic-fixture", acquiredAt: "2026-01-01T00:00:00Z", publishedAt: null, content: c.quote });
    const evidence = Evidence.parse({ sourceVersionId: version.id, start: 0, end: c.quote.length, quote: c.quote });
    const claim = Claim.parse({ id: "c", subjectId: "o", statement: c.quote, epistemic: "supported", modality: "required", temporal: "current", evidence: [evidence] });
    const req = Requirement.parse({ id: "r", description: c.requirement, importance: "hard", origin: "user" });
    const assessment = Assessment.parse({ requirementId: "r", status: "met", reason: "synthetic supported condition", claimIds: ["c"] });
    const classify = (a = assessment, cl = claim, v = version) => groupCandidate([req], [a], [cl], [v]);
    test("same generic schema, exact evidence, supported condition", () => {
      expect(Opportunity.parse({ id: "o", title: c.title, kind: c.kind, entityIds: [], claimIds: ["c"] }).kind).toBe(c.kind);
      expect(verifiesEvidence(evidence, version)).toBe(true);
      expect(classify()).toBe("priority");
    });
    test("unknown, conflict, historical and inference survive", () => {
      expect(classify({ ...assessment, status: "unknown", claimIds: [] })).toBe("needs-verification");
      expect(classify({ ...assessment, status: "conflicting" })).toBe("needs-verification");
      expect(classify(assessment, { ...claim, temporal: "historical" })).toBe("needs-verification");
      expect(classify(assessment, { ...claim, epistemic: "inferred" })).toBe("needs-verification");
    });
    test("hard conflict only with verified current required evidence", () => {
      const violation = { ...assessment, status: "violated" as const };
      const negativeClaim = { ...claim, epistemic: "refuted" as const };
      expect(classify(violation, negativeClaim)).toBe("excluded");
      expect(classify(violation, { ...negativeClaim, modality: "preferred" })).toBe("needs-verification");
      expect(classify(violation, negativeClaim, { ...version, content: "changed content" })).toBe("needs-verification");
      expect(groupCandidate([req], [violation, assessment], [claim], [version])).toBe("needs-verification");
    });
    test("soft mismatch remains visible", () => {
      expect(groupCandidate([{ ...req, importance: "soft" }], [{ ...assessment, status: "violated" }], [claim], [version])).toBe("alternative");
    });
  });
}

test("unconfirmed inference cannot become a constraint", () => {
  expect(Requirement.safeParse({ id: "r", description: "location", importance: "hard", origin: "inferred" }).success).toBe(false);
});
test("unsupported factual assessment is rejected", () => {
  expect(Assessment.safeParse({ requirementId: "r", status: "met", reason: "guess", claimIds: [] }).success).toBe(false);
});
