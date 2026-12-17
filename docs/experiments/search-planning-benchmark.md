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

Until the report has been manually adjudicated and original-query coverage is
protected, CAMPUS_LUMEN_SEARCH_PLANNER remains disabled by default.


## Live provider validation (2026-12-17)

### Credential and adapter smoke tests

- The local EXA_API_KEY was detected without printing or exposing its value.
- `bun run experiment:exa-search`: four real search scenarios completed, eight results per scenario, provider-reported cost USD 0.028.
- `bun run experiment:exa-content`: four selected public pages returned non-empty text, zero unreturned URLs, provider-reported cost USD 0.004.
- Qwen3.8-Flash through the local VLab OpenAI-compatible endpoint passed the existing model-runtime experiment. The paired benchmark also successfully used it to produce six search plans.
- Qoder CLI's Exa MCP integration is independent of the application's direct Exa API key and remains configured separately.

### Date-aware paired run

The six scenarios were rerun with 2027 in the opportunity queries (and a recent-listing query for housing). Model: Qwen3.8-Flash. Report: `/tmp/campus-lumen-search-planning-2027-2026-12-17.json`.

| Measure | Direct | Model-expanded |
|---|---:|---:|
| Exa requests | 6 | 18 |
| Provider-reported Exa cost | $0.042 | $0.126 |
| Returned URLs | 30 | 26 |
| Search time summed across scenarios | 8.3 s | 15.8 s |
| Model planning time | — | 64.2 s total / 10.7 s average |

Across the six paired scenarios, 16 URLs overlapped, expansion added 10 URLs, and 14 direct-only URLs were absent from the expanded result sets. Internship discovery added no new URL and returned only two results versus five for direct search. Other scenarios surfaced additional pages, including 2027 university competition notices, a USTC summer-research listing/profile, a FuSEP page whose current body references 2027, and USTC/Hefei housing resources. Some additions were older or peripheral (for example, OSPP 2026), so the added-URL count must not be interpreted as a relevance or quality gain.

The runner's manual-review fields remain unfilled. This run is operational evidence, not a completed relevance/authority/freshness adjudication. The VLab gateway does not expose model-planning cost, so that cost is excluded.

### Implementation finding

The current discovery implementation divides the requested result limit evenly across all planned queries. With a limit of five and three queries, each query receives only two results. Consequently, model expansion can omit direct-query results that would have appeared in the five-result direct run. This is visible in the 14 direct-only URLs.

Before enabling expansion, revise the result contract so the original query's coverage is preserved and complementary results are presented as a separate supplemental set (or otherwise allocated without silently sacrificing the baseline). Then manually adjudicate the six scenarios and reassess the latency/cost trade-off. The feature flag remains off.
