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

## Preliminary model comparison (2026-12-17)

A repeatable synthetic-fixture comparison is available as `bun run benchmark:models`. It uses the same extraction prompt and six Chinese fixtures (summer research, internship, competition, course, housing, scholarship) for each configured model. The default candidates are `Qwen4-Max`, `DeepSeek-V4-Pro`, and `Qwen3.8-Flash`. It records latency, exact source-offset validity, unanchored proposals, normalized exact-duplicate statements, and exact-substring coverage of predeclared gold quote fragments. Set `CAMPUS_LUMEN_BENCHMARK_MODELS`, `CAMPUS_LUMEN_BENCHMARK_SCENARIOS`, and `CAMPUS_LUMEN_BENCHMARK_OUTPUT` to narrow or redirect a run.

### First live run

| Model | Successful fixtures | Gold quote fragments | Mean latency on successful fixtures | Notes |
|---|---:|---:|---:|---|
| Qwen4-Max | 6/6 | 44/46 (95.7%) | 11.0 s | 52 proposals; all had exact source offsets; no unanchored or duplicate statements |
| DeepSeek-V4-Pro | 2/6 | 14/14 (100% of successful fixtures) | 21.3 s | 4/6 timed out at 30 s |
| Qwen3.8-Flash | 2/6 | 10/11 (90.9% of successful fixtures) | 19.8 s | 4/6 timed out at 30 s |

A same-fixture competition recheck then returned 9/9 gold quote fragments for both Qwen3.8-Flash (23.5 s) and Qwen4-Max (9.6 s); DeepSeek-V4-Pro timed out again at 30 s. All successful outputs had exact source offsets and zero unanchored proposals. On Qwen4-Max internship, the two exact-fragment misses were composite source phrases split into smaller atomic claims (three job-role claims and two schedule claims); manual inspection found the component facts represented, so the fragment metric is conservative in that case.

**Preliminary decision:** Qwen4-Max is the strongest current primary-model candidate for extraction: it completed all six fixtures, had the lowest observed mean latency, and high gold-quote coverage. Keep Qwen3.8-Flash as the lightweight/backup candidate pending more runs. Do not select DeepSeek-V4-Pro as the default yet because repeated timeouts were observed. Do not change the application default solely from this run.

This is not a final model-quality ranking. Fixtures are synthetic; quote-fragment recall is a deterministic proxy, not semantic entailment or human relevance scoring. The first run was sequential, so provider load may have confounded later models. Billing/credits are not exposed by the VLab-compatible gateway. Repeat runs, manually adjudicated real USTC notices, and provider-side cost/usage data are required before changing production defaults.

### Network path and direct-access finding

Campus Lumen already calls a loopback endpoint (`127.0.0.1:18963/v1`) and the SSH local forward carries traffic to the VLab gateway (`127.0.0.1:8963` on VLab). A direct HTTP request to `vlab.ustc.edu.cn:8963` from the workstation had a reachable TCP socket but the HTTP peer closed the connection; the same authenticated `/v1/models` request through the SSH forward returned HTTP 200. Therefore:

- Keep the existing SSH forward as the confirmed transport for this VLab endpoint.
- Do not add a second local HTTP reverse proxy in front of the loopback endpoint; it would add a hop without removing VLab.
- A direct Qoder Enterprise route is a separate option to investigate. Official Qoder docs describe Service Account authentication and an SDK token scope example containing `models.read chat.completions`, but the reviewed public docs do not specify a standalone raw OpenAI-compatible inference URL. The official Qoder Agent SDK is a supported Agent integration, not a drop-in Vercel AI SDK `LanguageModel`.
- Service Account model access is subject to organization capability and billing setup. Qoder's documentation describes Service Account pay-as-you-go at 0.046 CNY/Credit; confirm the school's enablement and billing with its Qoder administrator before creating or using one.

Official references: [Qoder SDK authentication](https://docs.qoder.cn/en/cli/sdk/authentication), [Qoder Service Account APIs](https://docs.qoder.cn/en/enterprise/service-account-api), [Qoder Service Account billing](https://docs.qoder.cn/enterprise/service-account), [Qoder custom models](https://docs.qoder.cn/en/qoder/custom-models).

## Important limitations

- A quote that exists at an exact source offset is only quote grounding. It does not prove the model's proposition is entailed by the quote, that the source is authoritative, or that the fact is current.
- Model-proposed category and temporal hints are not verified. They must not trigger hard exclusion or become user constraints.
- Long-source extraction through the shared gateway has shown variable latency and timeouts. Do not use this as a production SLA. Add bounded retries, incremental persistence, and explicit partial results before relying on it in a user-facing workflow.
- The small source catalog is manually selected. It is neither exhaustive nor a benchmark gold set.
- The current model experiment is not evidence that Qwen3.8-Flash is the best provider/model. Compare alternatives on the same frozen, independently adjudicated tasks before selecting defaults.
