import { exaSearchProviderFromEnv } from "../../src/search/exa-provider";

const provider = exaSearchProviderFromEnv();
const queries = [
  {
    name: "research",
    query: "2027 undergraduate summer research opportunities at University of Science and Technology of China",
    objective: "Find current official university, department and laboratory announcements. Prefer primary USTC sources; extract eligibility, dates and program scope.",
    includeDomains: ["ustc.edu.cn"],
  },
  {
    name: "internship",
    query: "2027 technical summer studentship internship undergraduate official application",
    objective: "Find official employer program pages, not reposts. Extract eligibility, duration, dates and location.",
  },
  {
    name: "competition",
    query: "2027 undergraduate engineering design competitions official registration China",
    objective: "Find official organizer or university announcements. Extract eligibility, deadline and rules.",
  },
  {
    name: "open-source",
    query: "2027 open source summer program student contributor official FAQ",
    objective: "Find official program pages and eligibility requirements, not blog summaries.",
  },
];

for (const item of queries) {
  const response = await provider.search({
    query: item.query,
    objective: item.objective,
    ...(item.includeDomains ? { includeDomains: item.includeDomains } : {}),
    limit: 8,
    timeoutMs: 20_000,
  });
  console.log(JSON.stringify({
    scenario: item.name,
    provider: response.provider,
    requestId: response.requestId,
    searchTimeMs: response.searchTimeMs,
    resolvedSearchType: response.resolvedSearchType,
    costUsd: response.costUsd,
    notices: response.notices,
    results: response.results.map(result => ({
      title: result.title, url: result.url, publishedAt: result.publishedAt,
      providerScore: result.providerScore, highlights: result.highlights,
    })),
  }, null, 2));
}
