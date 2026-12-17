# 0006 — Retrieve full text only for selected sources

Status: accepted for the Phase 0 provider experiment; live API validation pending.

## Context

Search highlights are useful for discovery but are not sufficient for claim extraction or exact evidence anchoring. Fetching full text for every search result is wasteful and may increase cost and unnecessary content processing.

## Decision

- Add a separate `ContentProvider` interface and Exa Contents API adapter using the official `exa-js` SDK.
- Retrieve content only for explicitly selected URLs, up to five per request.
- Require HTTPS URLs, bound content to 1,000–24,000 characters (default 16,000), and apply a 20-second request timeout.
- Request Exa text with `livecrawl: "preferred"` for selected sources.
- Preserve provider request ID, cost, URL, title, provider-reported publication date, author, text length and URLs not returned. A shared SourceVersion builder creates deterministic content hashes and records whether the text came from direct HTTP or provider extraction.
- Do not treat provider-reported publication dates as verified facts. Do not treat retrieved text as an Evidence record until it is versioned and exact offsets are checked.
- Keep search and content retrieval separate so the system does not fetch every candidate.

## Limitations

No local `EXA_API_KEY` is configured. The adapter is validated with deterministic mocks only; live crawl behavior, extraction quality, cost and availability remain unverified. The content provider returns extracted text, not original HTML or a complete archival snapshot.
