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
