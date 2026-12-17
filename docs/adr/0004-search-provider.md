# 0004 — Pluggable search providers; Exa as first adapter candidate

Status: provisional for Phase 0. Not yet selected as the production default.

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
