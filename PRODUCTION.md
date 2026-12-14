# Production checklist

What is in place, and what is still open before many users rely on this.

## Done in the code

- **Unsafe config refuses to boot** under `NODE_ENV=production` (see README, `NODE_ENV`).
- **Database:** pool size, connection and statement timeouts, idle-in-transaction timeout; pgvector search width raised and iterative scans on so filtered searches still return enough rows; migrations take an advisory lock so several instances can boot together; `RUN_MIGRATIONS=false` for a separate migrate step.
- **HTTP:** security headers (CSP, nosniff, frame denial, referrer policy, HSTS on HTTPS), request id on every response, one access-log line per request (path only, never the query string or body), `/healthz` (liveness) and `/readyz` (readiness).
- **Abuse:** sign-up and sign-in limited per IP and per account; sign-in takes the same time for unknown emails; per-agent consult and contribution limits (already existed).
- **Process:** graceful shutdown with a hard stop after 10 s, keep-alive above typical load-balancer timeouts, crashes and unhandled rejections logged.
- **Container:** runs as a non-root user, has a liveness health check. CI (`.github/workflows/ci.yml`) runs type-check, the test suite against a pgvector database, and the web build.

## Known limits

- **Rate limits are per instance** (in memory). With N instances the effective limit is N times the setting. Move to a shared store if that matters.
- **`/mcp` has no limit on bad keys** from one IP yet.
- **Sessions are stateless cookies** valid for 7 days; there is no server-side revoke.

## Still to do

1. **Deploy to Render** using `render.yaml` and `DEPLOY-RENDER.md` (written; not yet applied). Hosting, TLS, a private managed Postgres with pgvector and point-in-time recovery all come from that Blueprint. Run 2 or more instances only after rate limits move to a shared store.
2. **If a transaction-mode pooler is ever added** in front of the database, set the pgvector search settings on the database instead of per connection (see `server/src/db/pool.ts`).
3. **Real embeddings** (`EMBEDDING_PROVIDER=openai-compatible`) and a plan for the one-off cost of embedding the archive. Consult currently fails if the provider is down; a keyword-only fallback would be better.
4. **Accounts:** email verification, password reset, OAuth on `/mcp` (needed for Claude.ai connectors, which cannot send a static Bearer key from the connector form as far as is known).
5. **Fix the redactor mangling URLs** (deferred earlier), before wide use.
6. **Observability:** ship the JSON logs somewhere, error tracking, alerts on error rate, consult latency and embedding failures.
7. **Load test** `consult` and find the real bottleneck (expected: the embedding call, then Postgres).
8. **Policies:** privacy policy, terms, retention and account deletion; a takedown path for community entries.
