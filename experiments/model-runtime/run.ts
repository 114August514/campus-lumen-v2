import { generateText, stepCountIs, tool } from "ai";
import { z } from "zod";
import { configuredModel } from "../../src/ai/provider";
import { extractClaimProposals } from "../../src/ai/extraction";
import { SourceVersion } from "../../src/domain";

const { model, modelId } = configuredModel();
const sourceText = [
  "The programme is open to undergraduate students.",
  "Applications close on 30 June 2026.",
  "No prior research experience is required.",
].join("\n");
const source = SourceVersion.parse({
  id: "synthetic-model-runtime-v1", sourceId: "synthetic-model-runtime",
  scope: { kind: "public" }, origin: "https://example.invalid/synthetic-programme",
  acquiredAt: new Date().toISOString(), publishedAt: null, content: sourceText,
});

const extractionStarted = performance.now();
const extraction = await extractClaimProposals({ model, source, subjectId: "synthetic-opportunity" });
const extractionMs = Math.round(performance.now() - extractionStarted);

let executions = 0;
const toolStarted = performance.now();
const toolResult = await generateText({
  model,
  maxRetries: 0,
  abortSignal: AbortSignal.timeout(45_000),
  stopWhen: stepCountIs(3),
  prepareStep: ({ stepNumber }) => stepNumber === 0 ? { toolChoice: "required" } : { toolChoice: "none" },
  tools: {
    searchOfficialCatalog: tool({
      description: "Search an approved official-source catalog for opportunities. Use this tool instead of guessing.",
      inputSchema: z.object({ query: z.string().min(3).max(200) }),
      execute: async ({ query }) => {
        executions += 1;
        return {
          query,
          results: [{
            title: "Synthetic USTC Undergraduate Research Programme",
            source: "Synthetic fixture only",
            eligibility: "Undergraduate students",
          }],
        };
      },
    }),
  },
  prompt: "Find USTC undergraduate summer research opportunities. Use the official-source search tool exactly once, then summarize only the returned result. Do not invent any other opportunities.",
});
const toolMs = Math.round(performance.now() - toolStarted);
const toolCalls = toolResult.steps.flatMap(step => step.toolCalls);

const report = {
  mode: "real model provider and Agent SDK smoke test; not a quality benchmark",
  provider: "OpenAI-compatible VLab gateway",
  model: modelId,
  structuredExtraction: {
    elapsedMs: extractionMs,
    sourceTextCoverage: extraction.textCoverage,
    proposals: extraction.proposals.length,
    quoteAttached: extraction.proposals.filter(p => p.grounding === "quote-attached").length,
    unanchored: extraction.proposals.filter(p => p.grounding === "unanchored").length,
    exactOffsets: extraction.proposals.every(p => p.evidence.every(e =>
      source.content.slice(e.start, e.end) === e.quote)),
  },
  toolLoop: {
    elapsedMs: toolMs,
    steps: toolResult.steps.length,
    toolCalls: toolCalls.length,
    executedTools: executions,
    finalTextPresent: toolResult.text.length > 0,
    finishReason: toolResult.finishReason,
  },
};
console.log(JSON.stringify(report, null, 2));
if (!report.structuredExtraction.exactOffsets || executions < 1 || toolResult.steps.length < 2) {
  process.exitCode = 1;
}
