import { z } from "zod";
import { Requirement } from "./domain";

export const IntentRequest = z.object({
  text: z.string().trim().min(1).max(8000),
}).strict();

const proposedImportance = z.enum(["hard", "soft", "unresolved"]);

export const IntentDraft = z.object({
  goal: z.string().trim().min(1).max(500),
  suggestions: z.array(z.object({
    description: z.string().trim().min(1).max(500),
    suggestedImportance: proposedImportance,
    // Exact user quote, or null for a proposed inference.
    userQuote: z.string().min(1).max(500).nullable(),
  })).max(12),
  questions: z.array(z.string().trim().min(1).max(300)).max(3),
});

export const RequirementSuggestion = z.object({
  requirement: Requirement,
  suggestedImportance: proposedImportance,
  userQuote: z.string().nullable(),
});

export const IntentProposal = z.object({
  goal: z.string().trim().min(1).max(500),
  suggestions: z.array(RequirementSuggestion).max(12),
  questions: z.array(z.string().trim().min(1).max(300)).max(3),
});
export type IntentProposal = z.infer<typeof IntentProposal>;
export type RequirementSuggestion = z.infer<typeof RequirementSuggestion>;

/** Even explicit-looking text is an AI proposal until the user confirms its meaning.
 * An exact quote establishes textual provenance, not the semantic interpretation.
 */
export function groundIntentDraft(text: string, value: unknown): IntentProposal {
  const draft = IntentDraft.parse(value);
  const seen = new Set<string>();
  return IntentProposal.parse({
    goal: draft.goal,
    suggestions: draft.suggestions.flatMap((item, index) => {
      if (seen.has(item.description)) return [];
      seen.add(item.description);
      const quote = item.userQuote && text.includes(item.userQuote) ? item.userQuote : null;
      return [{
        requirement: { id: "suggestion-" + index, description: item.description, origin: "inferred", importance: "unresolved" },
        suggestedImportance: quote ? item.suggestedImportance : "unresolved",
        userQuote: quote,
      }];
    }),
    questions: [...new Set(draft.questions)],
  });
}
