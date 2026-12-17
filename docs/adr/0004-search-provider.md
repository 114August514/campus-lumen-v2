# 0004 — Pluggable search providers; Exa as first adapter candidate

Status: provisional for Phase 1. Exa remains the first adapter candidate; no production default is selected.

## Context

The product needs semantic information discovery, source diversity, freshness controls, domain filters and usable source snippets. A homegrown keyword matcher is not an acceptable product search strategy. Search snippets and provider relevance scores are discovery metadata, not evidence or confidence.

## Decision

- Define a provider-neutral `SearchProvider` contract.
- Implement the first adapter with the official `exa-js` SDK (MIT).
- Start with Exa `auto` search and `highlights: true`; request only concise discovery context. Fetch full content only for selected sources in a later step.
- Preserve provider request IDs, search time, cost, resolved search type, warnings/notices, result rank and provider score for inspection.
- Do not treat provider scores as probabilities or highlights as verified Evidence.
- Keep Tavily and Brave as alternatives. Compare on the same Chinese/USTC and cross-domain task set before choosing a production default.
- Keep the local literal matcher only as a deterministic diagnostic baseline, not as product search.
- When a model is configured and the explicit experimental flag is enabled, optionally generate at most two complementary semantic search queries. Always execute the original user query as well; if planning fails or is unavailable, fall back to that original query.
- Send only user-confirmed hard conditions and preferences to the planner. Exclude unresolved conditions and inferred suggestions.
- Execute at most two provider queries concurrently. Merge duplicate results by canonical URL, retain the provider ranks and query matches, and never synthesize a cross-query confidence or relevance score.
- Display the generated queries, their purposes, total elapsed time and external provider cost separately from model-planning cost. Search remains an explicit user action.

## Evidence

The ChatGPT-connected Exa search integration found official USTC 2027 research and training-program pages in Chinese queries. This is an index-quality signal only; it is not a local project API integration. The project machine currently has no Exa/Tavily/Brave/Firecrawl API key configured.

The official Exa JavaScript SDK is MIT-licensed and exposes typed search results, highlights, request metadata, cost and cancellation/timeout controls.

## Limitations

- No live request has been made from the Campus Lumen application because `EXA_API_KEY` is not configured.
- Search quality on Chinese USTC opportunities, freshness, primary-source recall and cost remain unmeasured in the project.
- Full source retrieval and exact Evidence creation are separate steps.
- External provider terms, retention, user consent and service authorization must be checked before production use.

## Consequences

The application can use a mature search provider without coupling domain logic to it. If Exa underperforms, replace the adapter or add another provider without changing the domain model.

## Phase 1 semantic query planning

POST /api/search/discover uses the configured model (when available) to propose
up to two complementary natural-language queries, then searches the original
user wording plus those suggestions through the existing provider adapter. The
original query is never replaced. A planning error falls back to one direct
provider search rather than blocking discovery. Search calls are bounded to two
concurrent requests and final results are deduplicated by canonical URL. The UI
shows each query and purpose, and how many queries surfaced each result.

The planner receives only user-confirmed hard conditions and soft preferences;
unresolved conditions are excluded. The user must explicitly initiate search.
The UI warns that the goal and confirmed conditions may be sent to the configured
model and that the generated queries are sent to the external search provider.

This is a candidate query-expansion strategy, not a validated ranking algorithm. It is disabled by default and requires the explicit CAMPUS_LUMEN_SEARCH_PLANNER=1 flag.
The local VLab tunnel exposes model metadata, but chat completions reject the placeholder credential with HTTP 401; no authorized model token or Exa key is configured in the project.
Representative scenario fixtures verify the contract, but query quality,
Chinese USTC recall, source diversity, freshness, cost and latency still need a
small adjudicated benchmark before enabling model expansion in real use.
