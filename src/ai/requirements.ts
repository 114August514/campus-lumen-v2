import { generateText, Output, type LanguageModel } from "ai";
import { groundIntentDraft, IntentRequest, type IntentProposal } from "../requirements";

export async function proposeIntent(model: LanguageModel, text: string, signal?: AbortSignal): Promise<IntentProposal> {
  const input = IntentRequest.parse({ text });
  const result = await generateText({
    model,
    output: Output.json(),
    maxOutputTokens: 1400,
    maxRetries: 0,
    abortSignal: AbortSignal.any([AbortSignal.timeout(30_000), ...(signal ? [signal] : [])]),
    system: [
      "Help the user express an information discovery or decision goal, regardless of domain.",
      "Return JSON only: {goal:string,suggestions:[{description:string,suggestedImportance:'hard'|'soft'|'unresolved',userQuote:string|null}],questions:string[]}.",
      "Use the user's language. Separate desired information from source facts. Do not invent a user profile or constraints.",
      "Hard means explicitly necessary, soft means preferred; ambiguous or inferred items are unresolved.",
      "userQuote must be a verbatim contiguous substring of the user's text, or null for an inference.",
      "Suggest up to 12 distinct criteria and at most 3 high-value clarifying questions, ordered by expected usefulness. Ask none if enough is known.",
      "These are proposals only; never imply a requirement is confirmed. Do not search or call tools.",
    ].join("\n"),
    prompt: input.text,
  });
  return groundIntentDraft(input.text, result.output);
}
