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
yet drive candidate assessment or survive a reload.

The search and content adapters both accept optional `EXA_BASE_URL` for a trusted
Exa-compatible endpoint; it must implement both search and contents. Model endpoints
use the existing OpenAI-compatible `CAMPUS_LUMEN_LLM_BASE_URL` configuration, including
compatible AI gateways. Configure only authorized endpoints in the server environment.
