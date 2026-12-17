# Phase 0 — search provider evaluation

## Candidate comparison (checked 2026-12-17)

| Provider | Relevant capability | Initial assessment |
|---|---|---|
| Exa | Semantic/auto search, domain and publication-date filters, result highlights, typed official JS SDK | First adapter candidate. Integrated highlights help avoid a custom search-to-snippet pipeline. |
| Tavily | LLM-oriented search, extract/crawl APIs, free monthly credits and student offer | Strong low-cost alternative; compare on Chinese official-source recall. |
| Brave Search API | Independent index, locale/language filters, LLM Context endpoint | Useful coverage baseline/fallback; API billing requires account setup. |
| Firecrawl | Search, scrape, crawl and map APIs | More relevant as a content acquisition/crawling option than the first discovery index. |

Official references:
- Exa [Search API](https://docs.exa.ai/reference/search), [JavaScript SDK](https://github.com/exa-labs/exa-js), [pricing](https://exa.ai/pricing), [education grants](https://exa.ai/education).
- Tavily [Search API](https://docs.tavily.com/documentation/api-reference/endpoint/search), [pricing](https://www.tavily.com/pricing).
- Brave [Search API](https://brave.com/search/api/).
- Firecrawl [pricing](https://www.firecrawl.dev/pricing).

Prices, quotas and program eligibility can change; verify them before committing to a budget. Exa's published developer plan currently includes monthly credits without a payment method, and an education-grant application for students. Tavily also advertises a student offer.

## Exa adapter

`src/search/exa-provider.ts` uses the official `exa-js` SDK and returns:
- result URL/title/published date/author;
- provider rank and provider score (not confidence);
- search highlights (not Evidence);
- request ID, resolved search type, latency, cost, warnings and notices.

It requests Exa `auto` search with `contents.highlights: true`. It does not request full page text for every result. A later source-selection step should fetch full contents, create a SourceVersion snapshot and verify exact quotation offsets.

## Local use

Set `EXA_API_KEY` in the untracked local `.env`, then run:

```sh
bun run experiment:exa-search
```

The smoke experiment runs four fixed task types: research, internship, competition and open-source. It prints provider metadata and source highlights. No API key is committed.

## Current evidence and limitations

- The ChatGPT-connected Exa search integration found official USTC 2027 research/training pages with Chinese queries. This is a useful index-quality signal, not a local project API test.
- No Exa/Tavily/Brave/Firecrawl API key is configured on the project machine. The local adapter has only been tested with deterministic mocked responses.
- The adapter tests validate mapping, filtering, cancellation and metadata. The UI now exposes an explicit public-source search action and labels returned highlights as unverified discovery snippets. It does not automatically search on every chat message. They do not establish recall, ranking quality, freshness or primary-source coverage.
- Search highlights and provider scores must never be treated as verified facts or eligibility decisions.
- The local keyword matcher remains a diagnostic baseline only; it is not the intended product search strategy.

## Evaluation before production selection

Run identical frozen queries across providers and domains. Record Recall@k, primary-source rate, source diversity, duplicate rate, freshness, useful highlight rate, latency and actual cost. Adjudicate relevant sources independently. Keep at least one held-out task set. Do not block the vertical slice if no provider is clearly superior; use the best available one behind the interface and expose uncertainty.


## Privacy boundary

Send only the minimum non-sensitive query needed for public-web discovery. Do not send names, email addresses, account identifiers, private source text or login-state content to a search API. User constraints that are sensitive should be applied locally after retrieval where possible. Provider API keys remain server-side. The adapter does not send Exa user identifiers or store user queries.


## Selected-source content retrieval

`src/search/exa-content-provider.ts` uses the official Exa Contents API through `exa-js`. It retrieves text only for explicitly selected HTTPS URLs (maximum five), with a bounded character budget and timeout. It uses `livecrawl: "preferred"` and preserves provider-reported metadata, cost, missing URLs and character counts.

Run the optional live probe after configuring `EXA_API_KEY`:

```sh
bun run experiment:exa-content
```

The provider-extracted text is not raw HTML, an immutable source archive, or verified Evidence. `createSourceVersionFromText` creates a deterministic SourceVersion and records `captureMethod: provider-extracted`; direct HTTP pilot captures are labeled separately. The selected-source integration is now available at POST /api/sources/analyze-batch: one to five user-selected URLs are retrieved in a single Contents API call, stored as immutable SourceVersion records, then passed through the existing model claim-proposal extractor with exact quote spans. Model extraction runs with a concurrency limit of two. Per-source failures remain visible, and a saved snapshot survives an extraction failure. No API key is currently configured, so the adapter and end-to-end path have only deterministic mock/protocol validation.

## Semantic query planning (Phase 1)

The explicit search action now calls /api/search/discover. If a model is
configured and CAMPUS_LUMEN_SEARCH_PLANNER=1, it proposes up to two complementary natural-language queries and
the service always searches the original wording too. Only confirmed hard/soft
conditions are provided to the planner; unresolved conditions are excluded.
The original query is the safe fallback when the planner is unavailable or
fails. Search calls run with a concurrency cap of two; duplicate URLs are
merged while retaining per-query provider ranks and query matches. No synthetic
relevance/confidence score is calculated.

The UI displays the actual queries and their purposes after execution. External
provider cost is shown separately and excludes model-planning cost. This
expansion strategy is not yet benchmarked: the project has no authorized LLM token or Exa key configured (the local VLab
model-list endpoint responds, but chat completions return HTTP 401 with a
placeholder credential). Before relying on it, compare direct search against
planned search on a small held-out set of Chinese USTC research, internship,
competition, open-source, course and housing tasks; manually adjudicate
primary-source relevance and duplicates. If expansion does not improve recall
or diversity enough to justify additional cost/latency, keep direct search.
