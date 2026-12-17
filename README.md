# Campus Lumen v2

An independent, evidence-grounded information discovery and decision workspace, initially for USTC students. Not an official university service.

Status: Phase 0 — experiments and a minimal vertical slice, not a production service.

## Development

```sh
bun install --frozen-lockfile
bun run dev
```

Checks:

```sh
bun run check
bun run build
bun run test:e2e
```

Optional live search experiment: configure `EXA_API_KEY` in your untracked `.env`, then run `bun run experiment:exa-search`.

## Project references

- [Domain language and product invariants](CONTEXT.md)
- [Contributor and agent rules](AGENTS.md)
- [Architecture decisions](docs/adr/)
- [Model runtime experiment](docs/experiments/model-runtime.md)
- [Search provider evaluation](docs/experiments/search-provider.md)

Work and acceptance are tracked in GitHub Issues and PRs. Apache-2.0. The original campus-lumen repository remains independent.
