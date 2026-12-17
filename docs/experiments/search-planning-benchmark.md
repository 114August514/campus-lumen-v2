# Semantic search planning benchmark

## Purpose

Compare direct natural-language Exa search with the optional model-expanded
strategy on paired public USTC/campus-information tasks. This is a small
engineering acceptance set, not a general search benchmark and not a model
leaderboard. It must be manually adjudicated before enabling
CAMPUS_LUMEN_SEARCH_PLANNER in the application.

## Scenarios

The runner contains six non-personal scenarios:

- USTC undergraduate summer research
- USTC student internships
- Undergraduate innovation competitions
- Student open-source programs
- USTC summer courses and training
- USTC-area student housing

Run the default two scenarios first, one scenario by ID, or the full set:

```sh
bun run benchmark:search-planning
bun run benchmark:search-planning -- --scenario=ustc-summer-research
bun run benchmark:search-planning -- --all
bun run benchmark:search-planning -- --all --output /tmp/campus-lumen-search-planning.json
```

The command requires EXA_API_KEY, CAMPUS_LUMEN_LLM_BASE_URL,
CAMPUS_LUMEN_LLM_API_KEY and CAMPUS_LUMEN_LLM_MODEL in the local environment.
Keep credentials in the local .env file; never paste them into chat or commit
them. The benchmark command is an explicit experiment and does not require
turning on the application's search-planner feature flag.

Each scenario runs the model planner once, then paired direct and expanded
provider searches with the same query, requirements, result limit and provider.
The report includes the actual query plan, request IDs, latency, external
provider cost, URLs, provider ranks, matched queries, domain coverage and
manual-review placeholders. The default output path is under /tmp. Model
planning cost is not currently exposed by the provider and is not included.

## Manual adjudication

For every direct and expanded result, fill:

- relevant: yes / no / uncertain
- primarySource: yes / no / uncertain
- freshness: current / stale / unknown
- duplicateOf: another result URL if both pages describe the same opportunity
- notes: why it is or is not useful for the stated scenario

Prefer official USTC departments/labs, organizers, employers and primary
program pages. A search snippet or provider score is not evidence. Open the
page before judging authority or freshness. Treat multiple URLs about the same
opportunity as duplicates when appropriate, but do not merge distinct editions
or programs merely because their names are similar.

Review the model's added queries for:
- preservation of the user's actual goal and confirmed constraints
- omission of unresolved constraints
- invented entities, dates or eligibility criteria
- leakage of personal identifiers into public queries
- meaningful coverage beyond the original wording

## Metrics and decision rule

The runner computes only descriptive set metrics: result counts, URL overlap,
direct-only and expanded-only URLs, unique domains and newly surfaced domains.
It deliberately does not calculate relevance, probability or a synthetic rank.

Compare manually judged primary-source relevance/recall, source diversity,
duplicate rate, freshness, total external provider cost and end-to-end latency.
Keep direct search as the default unless expansion consistently adds useful
primary sources without dropping important direct-query coverage or introducing
query distortion. A practical pilot gate is at least one additional relevant
primary source in four of the six scenarios, no material loss of critical
sources, and a cost/latency increase that is acceptable for the user task.
This threshold is a project acceptance rule, not a statistical guarantee.

Until a valid VLab model credential and Exa key are configured and the report
has been adjudicated, CAMPUS_LUMEN_SEARCH_PLANNER remains disabled by default.
