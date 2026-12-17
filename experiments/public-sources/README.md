# Public-source feasibility pilot

Run from repository root:

```sh
bun install --frozen-lockfile
bun run check
bun run pilot:public
bun run pilot:public -- 本科生 报名
bun run pilot:public -- --replay public-ABC123 本科生 报名
```

Use the actual directory name printed by a live run in place of public-ABC123.
Live capture and offline replay are separate; replay never calls the network.
Local normalized text snapshots and reports live under ignored data/captures/.
Do not commit source captures or private data. Hashes identify normalized text,
not the original HTML; exact offsets refer to that text, not the live page.

The catalog is a small manually selected list of public primary sources. It
tests feasibility, not coverage. Literal term matching intentionally keeps
cross-category hits and is not semantic matching, eligibility or recommendation.
Extraction can omit JS-rendered text, non-UTF-8 material, attachments, and
content outside selected HTML elements; timestamps not established are null.
There is no source-authority/entailment scoring or automatic hard exclusion.
This is a local CLI, not an arbitrary-URL network-facing API.

The real benchmark and separate authorized-browser acquisition are tracked in
Issues #5 and #4. No external judge or model call is required for this pilot.
