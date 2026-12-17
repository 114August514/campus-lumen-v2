import { describe, expect, test } from "bun:test";
import { groundClaimDrafts, type ClaimDraft } from "../src/ai/extraction";
import { SourceVersion, verifiesEvidence } from "../src/domain";

const source = SourceVersion.parse({
  id: "version-1", sourceId: "source-1", scope: { kind: "public" },
  origin: "https://example.org/programme", acquiredAt: "2026-01-01T00:00:00Z",
  publishedAt: null,
  content: "Open to undergraduate students.\nApplications close on 30 June.\nOpen to undergraduate students.",
});
const draft = (quote: string, statement = "A candidate statement"): ClaimDraft => ({
  statement, quote, category: "eligibility", temporalHint: "unknown",
});

describe("model claim proposal grounding", () => {
  test("attaches every exact occurrence with reproducible offsets", () => {
    const proposals = groundClaimDrafts("opportunity-1", source, [
      draft("Open to undergraduate students."),
    ]);
    expect(proposals).toHaveLength(1);
    expect(proposals[0]!.grounding).toBe("quote-attached");
    expect(proposals[0]!.evidence).toHaveLength(2);
    expect(proposals[0]!.evidence.every(e => verifiesEvidence(e, source))).toBe(true);
  });
  test("does not fabricate evidence for an inexact model quotation", () => {
    const proposals = groundClaimDrafts("opportunity-1", source, [
      draft("Open to all undergraduate students."),
    ]);
    expect(proposals[0]!.grounding).toBe("unanchored");
    expect(proposals[0]!.evidence).toHaveLength(0);
  });
  test("does not silently promote a quote-attached proposal to a supported claim", () => {
    const proposals = groundClaimDrafts("opportunity-1", source, [
      draft("Open to undergraduate students.", "All undergraduate students are guaranteed admission."),
    ]);
    expect(proposals[0]!.grounding).toBe("quote-attached");
    expect("epistemic" in proposals[0]!).toBe(false);
  });
  test("proposal IDs are stable for the same version and input order", () => {
    const a = groundClaimDrafts("opportunity-1", source, [draft("Applications close on 30 June.")]);
    const b = groundClaimDrafts("opportunity-1", source, [draft("Applications close on 30 June.")]);
    expect(a[0]!.id).toBe(b[0]!.id);
  });
});
