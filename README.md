# Campus Lumen v2

An independent, evidence-grounded information discovery and decision workspace, initially for USTC students. Not an official university service.

Status: Phase 0 — experiments and a minimal vertical slice, not a production service.

## Development

```sh
bun install --frozen-lockfile
bun run server:dev  # terminal 1: local API
bun run dev         # terminal 2: Vite frontend
```

Checks:

```sh
bun run check
bun run build
bun run test:e2e
```

Optional live search/content experiments: configure `EXA_API_KEY` in your untracked `.env`, then run `bun run experiment:exa-search` or `bun run experiment:exa-content`.

The local API binds to 127.0.0.1:3001 and the Vite dev server proxies /api. The workspace has an explicit **搜索公开来源** action that calls /api/search. Without a provider key, /api/health reports `searchProvider: null` and /api/search returns 503 rather than fake results. Returned highlights are discovery snippets, not verified evidence.

## Project references

- [Domain language and product invariants](CONTEXT.md)
- [Contributor and agent rules](AGENTS.md)
- [Architecture decisions](docs/adr/)
- [Model runtime experiment](docs/experiments/model-runtime.md)
- [Search provider evaluation](docs/experiments/search-provider.md)

Work and acceptance are tracked in GitHub Issues and PRs. Apache-2.0. The original campus-lumen repository remains independent.

## Analyze existing public snapshots without a search key

Run `bun run pilot:public` to capture the operator-selected public catalog.
Set `CAMPUS_LUMEN_PUBLIC_SNAPSHOTS` to its printed directory in the local environment.
Start the API and frontend as above; in the Sources tab click 浏览本地公开资料.
The saved text can be inspected without any model or search key. Configure an
authorized model endpoint to extract candidate statements from a selected snapshot.
The UI displays the exact quote offsets and version ID, not verified semantic facts.
No automatic eligibility decision is made. Model failures leave snapshots intact.

The local API is not a multi-user deployment. Only configure a directory of
trusted public captures; do not point it at private or login-state documents.

## Requirement clarification (Phase 1)

The requirement tab accepts a goal description, optionally sends it to the configured
model for unconfirmed suggestions and clarification questions, and allows manual
conditions without a model. User confirmation is required before a suggestion becomes
a hard condition or soft preference. This state is currently in memory; it does not
survive a reload. Confirmed requirements can now drive candidate comparison.

The search and content adapters both accept optional `EXA_BASE_URL` for a trusted
Exa-compatible endpoint; it must implement both search and contents. Model endpoints
use the existing OpenAI-compatible `CAMPUS_LUMEN_LLM_BASE_URL` configuration, including
compatible AI gateways. Configure only authorized endpoints in the server environment.

## Candidate comparison (Phase 1)

In the Requirements tab, explicitly confirm or manually add conditions, then open
Comparison and load the public snapshots. Select up to four stored source versions
and start comparison. The optional operator public-snapshot directory and selected
public-source store are both available; this is not a new live search.

The current slice evaluates a source document directly against confirmed requirements
through the existing AI SDK. Each non-unknown match proposal must include exact
quotes in the evaluated text window. It does not promote match proposals into
verified Claims, infer missing user constraints, or automatically exclude candidates.
One source document is currently treated as one candidate; multi-source opportunity
resolution is not implemented. The UI keeps failures visible, streams completed
candidate results into the comparison table (at most two concurrent requests),
and can export the results and evaluated requirements as JSON. Cancellation aborts
the browser request; upstream cancellation and cost recovery are not guaranteed.
The export is a local file, not a persisted or resumable in-app artifact.

Comparison is local-development only. Configure an authorized model endpoint
before invoking it. No search API key is needed for existing public snapshots.

## Resumable local information task (Phase 1)

Enter a goal and choose 启动信息任务 to start model-based requirement proposals
and local public snapshot listing concurrently. Confirm or manually add the
conditions; choose candidates and compare. The task does not send the goal
automatically to an external search provider. Ordinary chat remains a demo;
live search and source acquisition still require explicit actions.

Use 保存工作区 in the context panel to explicitly save a versioned checkpoint
in this browser's localStorage. It contains the requirement draft, confirmations,
clarification answers, selected source references and comparison results, not
provider credentials or full source snapshots. It replaces the previous single
checkpoint; 恢复工作区 restores it, and 删除保存副本 clears the stored copy.
Do not save sensitive information on shared devices. Browser data deletion also
deletes the checkpoint. No sync, server-side task queue or multi-user support.

On restoration, in-flight comparison rows become interrupted; no request
automatically resumes. 继续未完成评估 retries failed/interrupted candidates
only if the confirmed requirements are unchanged. Completed results are reused.
Changing conditions requires a new comparison. The browser-level abort signal
does not establish cancellation of upstream model work or billing.

## Selected-source batch acquisition (Phase 1)

After an explicit public-source search, select up to five result URLs and choose
获取全文并分析. The server calls the configured ContentProvider once for the
selected URLs, persists each returned text as an immutable public SourceVersion,
then runs extraction with at most two model requests concurrently. Each item
reports its own retrieval, persistence or extraction status. If model extraction
fails after a successful capture, the saved snapshot remains available for a
later retry; successful sources are not discarded because another source failed.
The comparison source list refreshes after the batch completes.

Only user-selected HTTPS search results are submitted to the content provider.
The UI explains that selected full text is sent to the configured model. Search
highlights and provider scores remain discovery metadata, not evidence. Provider
publication dates remain unverified. The batch endpoint is a local-development
boundary, not an authenticated multi-user service. No Exa key is configured on
the development machine, so live provider behavior remains unverified; tests use
deterministic provider and model fixtures.

## Semantic multi-query discovery (Phase 1)

The explicit 搜索公开来源 action calls the provider-neutral discovery endpoint.
When a model endpoint is configured and CAMPUS_LUMEN_SEARCH_PLANNER=1, the planner may add up to two complementary
natural-language queries; the user's original wording is always searched too.
Only confirmed hard conditions and soft preferences are sent to the planner.
Unresolved conditions are excluded and never silently become search filters.
If planning is unavailable or fails, search falls back to the original query.
Provider calls are limited to two concurrent requests; duplicate URLs are
merged while preserving the queries and provider ranks that surfaced them.
No synthetic cross-query relevance score is produced.

The UI shows the actual queries, purposes, query-match count and external search
cost (excluding model-planning cost). Search remains an explicit user action.
The local VLab tunnel exposes Qoder models through an OpenAI-compatible endpoint.
On the current development machine, `/v1/models` and `/v1/chat/completions` both
returned HTTP 200 for `Qwen3.8-Flash`; `bun run experiment:model-runtime` also
passed against that gateway (three quote-attached proposals with exact offsets
and one completed tool call). The model endpoint is configured in the local,
git-ignored `.env`. Keep `CAMPUS_LUMEN_SEARCH_PLANNER=0` until the paired USTC
search benchmark is manually adjudicated and original-query coverage is protected. The Qoder CLI's keyless Exa MCP integration is separate
from this app's `exa-js` adapter, which still requires `EXA_API_KEY`.

## Search planning benchmark

Before enabling model-assisted query expansion, run the paired direct-vs-expanded
benchmark described in docs/experiments/search-planning-benchmark.md. The runner
compares public USTC/campus scenarios, records query sets, URLs, provider ranks,
matched queries, domains, latency and external provider cost, and leaves
relevance/primary-source/freshness fields for manual adjudication. It does not
invent a relevance score. The application feature flag stays off until this
small acceptance set shows a useful improvement.
