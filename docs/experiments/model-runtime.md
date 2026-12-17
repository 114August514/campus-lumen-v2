# Phase 0 — model runtime and Agent harness experiment

## Decision under evaluation

Use the Vercel AI SDK as the application-facing TypeScript model interface. Use its OpenAI-compatible provider for gateways such as VLab Qoder, Zod-validated JSON/tool inputs, and controlled multi-step tool execution. This reuses provider and orchestration code; Campus Lumen retains its own domain policies, access checks, task state and evidence model.

Use OMP as the developer coding harness when it helps. OMP is not the Campus Lumen application runtime. Codex CLI remains an alternative to compare; do not embed a coding-agent CLI in the production service.

## Qoder integration boundary (2026-12-17)

- Qoder CN CLI is an Agent runtime, not itself an OpenAI-compatible model endpoint. The official Qoder Agent SDK drives that runtime over a local JSONL process protocol and exposes planning, tool execution, permissions, sessions and events. It is not a drop-in Vercel AI SDK `LanguageModel`.
- For Campus Lumen's existing `LanguageModel` interface, use the VLab OpenAI-compatible gateway and select a model ID exposed by that gateway. The local development machine has verified `/v1/models` and `/v1/chat/completions` with `Qwen3.8-Flash`; the existing model-runtime smoke test also passed against it.
- Keep the Agent SDK as a separate future integration option only if a product workflow explicitly needs Qoder's full Agent Harness. Do not embed the coding-agent runtime merely to access a model that is already reachable through VLab.
- Exa is a search/content provider, not a model provider. Exa MCP is configured for Qoder CLI's public-web search and fetch tools; Campus Lumen's direct `exa-js` adapter remains a separate integration requiring `EXA_API_KEY`.
- The local Exa direct API credential was subsequently configured in the git-ignored `.env`; the real search smoke test completed four scenarios (eight results each), and the content smoke test returned four non-empty documents. The paired six-scenario Qwen3.8-Flash + Exa run is recorded in `docs/experiments/search-planning-benchmark.md`.

## Local configuration

The endpoint and credentials are supplied only through environment variables:

- `CAMPUS_LUMEN_LLM_BASE_URL`
- `CAMPUS_LUMEN_LLM_API_KEY`
- `CAMPUS_LUMEN_LLM_MODEL`
- `CAMPUS_LUMEN_LLM_STRUCTURED_OUTPUTS` (defaults to false; enable only after provider-specific verification)

Example SSH tunnel for an operator who already has a configured host alias:

```sh
ssh -N -L 127.0.0.1:18963:127.0.0.1:8963 <authorized-vlab-host-alias>
```

Copy `.env.example` to `.env` and insert an authorized key locally. Never commit `.env`, API keys, or captured source snapshots.

## Verified experiments on 2026-12-17

- VLab OpenAI-compatible model listing authenticated successfully and returned 13 model IDs.
- Qwen3.8-Flash completed ordinary chat and JSON-mode requests.
- AI SDK `generateText` executed a typed function tool, returned the tool result to the model, and completed a two-step tool loop.
- AI SDK `Output.json()` produced parseable JSON for a fixed public Chinese competition notice in a one-off compatibility probe (10 claim drafts; 19.1 s). This is a feasibility result, not an accuracy score.
- OMP 19.0.1 loaded an isolated custom OpenAI-compatible provider configuration, called Qwen3.8-Flash, and used its read tool to read a fixed local fixture (3.75 s). The test profile lived under `/tmp`, not the user's global configuration.
- Codex CLI was present as 0.178.0-alpha.5; no product integration or provider compatibility was established. Pi was not installed and was not needed for this phase.

## Important limitations

- A quote that exists at an exact source offset is only quote grounding. It does not prove the model's proposition is entailed by the quote, that the source is authoritative, or that the fact is current.
- Model-proposed category and temporal hints are not verified. They must not trigger hard exclusion or become user constraints.
- Long-source extraction through the shared gateway has shown variable latency and timeouts. Do not use this as a production SLA. Add bounded retries, incremental persistence, and explicit partial results before relying on it in a user-facing workflow.
- The small source catalog is manually selected. It is neither exhaustive nor a benchmark gold set.
- The current model experiment is not evidence that Qwen3.8-Flash is the best provider/model. Compare alternatives on the same frozen, independently adjudicated tasks before selecting defaults.
