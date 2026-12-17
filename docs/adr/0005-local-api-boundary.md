# 0005 — Local Hono API boundary

Status: accepted for Phase 0 development.

## Context

The React client must not contain model or search API credentials. Search providers should be replaceable and the browser should communicate with an application-owned boundary rather than calling provider APIs directly.

## Decision

- Use Hono for the first modular-monolith HTTP boundary, running on Bun.
- Bind the development server to loopback by default.
- Expose `GET /api/health` and a validated `POST /api/search`.
- Inject a provider through `createApp` for deterministic tests; production wiring reads the optional `EXA_API_KEY` from the server environment.
- Validate request payloads with the shared Zod schema. Propagate request cancellation. Return sanitized upstream errors.
- Vite proxies `/api` to the local Hono server during development. The React workspace calls `POST /api/search` only when the user explicitly selects public-source search; normal chat messages do not automatically incur search-provider calls.

## Limitations

This is a local development boundary only. It has no user authentication, authorization, per-user quotas, persistence, rate limiting, CSRF strategy or production deployment hardening. Do not expose it publicly until these controls are designed and tested. A missing API key returns an explicit 503; the server must not fabricate results.
