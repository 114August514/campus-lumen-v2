# 0002 — Reuse an application model SDK; keep domain orchestration owned

Status: accepted for the first vertical slice, subject to provider-level validation.

## Context

Campus Lumen needs provider portability, typed structured outputs, tool calls, streaming, cancellation and bounded multi-step execution. Rebuilding model clients and tool loops would duplicate mature infrastructure. Coding-agent CLIs are useful developer tools but should not become a production dependency.

## Decision

- Use Vercel AI SDK Core as the application-facing TypeScript model interface for the first vertical slice.
- Use `@ai-sdk/openai-compatible` for OpenAI-compatible gateways such as the authorized VLab Qoder endpoint.
- Use Zod to validate model-proposed payloads. Use `Output.json()` only where JSON mode has been tested; validate the result with the application's own Zod schema.
- Use AI SDK tools and bounded step limits for model tool calls. The application owns tool authorization, access scope, task state, persistence, cancellation, retry policy and domain decisions.
- Keep provider/model selection configuration-based. No model name or gateway URL is a domain invariant.
- OMP may be used as an isolated developer coding harness. Do not embed OMP or Codex CLI in the product service.
- Do not adopt LangGraph, Mastra, or a custom agent runtime until a real workflow demonstrates a gap that AI SDK Core cannot cover.

## Evidence

On 2026-12-17, VLab model discovery and Qwen3.8-Flash chat/tool-call requests succeeded. An AI SDK tool call was executed and its result returned to the model in a two-step run. A small synthetic extraction produced three quote-attached proposals with exact offsets. OMP 19.0.1 also used an isolated OpenAI-compatible provider profile and its read tool successfully.

## Limitations

- Provider compatibility is not uniform. Structured JSON Schema response mode and strict tool schemas were unreliable or timed out in some Qoder tests; capability flags therefore default off. JSON mode and Zod post-validation are used in the current experiment.
- Long-source extraction has variable latency and has timed out. It is not a production-ready service or an accuracy benchmark.
- Exact quotation presence verifies location, not semantic entailment, source authority, temporal validity, or eligibility.
- Model proposals must not become supported facts or automatic exclusions without independent evaluation.
- VLab service usage and deployment authorization must be confirmed before shared/production use.

## Consequences

We reuse the provider and tool execution machinery, while keeping product semantics replaceable and testable. The first vertical slice can proceed with explicit partial results and evidence review; unresolved provider quality does not block the rest of the product.
