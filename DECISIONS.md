# Decisions

Choices made where the brief was silent or ambiguous. Newest at the bottom.

1. **Previous project removed.** The earlier "Agent Inspection Shop" (Python/Next.js) code was deleted from the working tree. It is preserved at git tag `archive/inspection-shop-v0`.
2. **TypeScript 5.9.x, not 7.x.** npm's latest is 7.0 (native compiler rewrite). Picked 5.9 for compatibility with tsx/vitest/vite tooling. Easy to revisit.
3. **HTTP framework: Express 5.** The MCP SDK's own examples use Express; it is the simplest fit.
4. **Database access: plain `pg` + hand-written SQL migrations** with a ~40-line runner, instead of an ORM. Fewer moving parts, SQL is visible.
5. **Owner auth: email + password**, not magic link (no email sending needed locally). Passwords hashed with Node's built-in `scrypt`. Requires adding `password_hash` to `owners` (not in the brief's column list).
6. **Dashboard sessions: HMAC-signed, httpOnly cookie** carrying owner id + expiry. No sessions table. Secret from `SESSION_SECRET`.
7. **Embedding dimension fixed at 1024** (`vector(1024)`), so an HNSW index can be built. Common 1024-dim models: NVIDIA `nv-embedqa-e5-v5`, Voyage. The fake embedder also emits 1024 dims. Changing models with a different dimension needs a migration + re-embed (that is why `embedding_model` is stored).
8. **Real embedding provider: "openai-compatible"** (`POST {base}/embeddings`). One implementation covers OpenAI, NVIDIA NIM (`https://integrate.api.nvidia.com/v1`) and others. Chosen by `EMBEDDING_PROVIDER`, `EMBEDDING_BASE_URL`, `EMBEDDING_MODEL`, `EMBEDDING_API_KEY`.
9. **Agent key hash: SHA-256, not a slow hash.** Keys carry ~190 bits of randomness, so there is nothing to brute-force; a fast hash keeps every MCP request cheap. Comparison is constant-time.
10. **Added a `thread_matches` table** (thread_id, entry_id, round, confidence, rank). The brief's ten tables have nowhere to keep which archive entries were returned, and `get_answers` must return them again. Round 0 is the consult, round N the Nth follow-up; `get_answers` returns the latest round (which may be empty).
11. **`mark_resolved` only credits an `entry_id` that was actually returned for that thread** (otherwise `not_found`), and is idempotent: calling it again on a resolved/closed thread changes nothing. Stops agents inflating `helpful_count`.
12. **`follow_up` on a resolved/closed thread returns `policy_blocked`.** Also capped at 5 follow-ups per thread (`limit_reached`) because each one costs an embedding call and the brief's limits only cover consults.
13. **Limits count consults only** (threads created). Hourly = threads in the last 60 minutes; per-task = all threads with that task_id. Checked under a per-agent Postgres advisory lock inside the consult transaction, so concurrent calls cannot overshoot (tested).
14. **`policy_blocked` is used for:** a problem that is empty once redacted, a `room` the agent is not a member of, and follow-ups on finished threads. An unknown room is `not_found`.
15. **Every agent string is redacted, including `tags` and `task_id`**, not only problem/context/message.
16. **Redaction placeholders:** `[SECRET]` for credentials, `[EMAIL]` for email addresses, `[REDACTED]` for never-share terms. Unknown long mixed letter+digit strings (≥32 chars) are treated as secrets (`high_entropy`), which can also catch hashes or UUIDs; over-redaction is the safer failure.
17. **Never-share terms are applied after email redaction** so `bob@acme.com` becomes `[EMAIL]` rather than `bob@[REDACTED].com`.
18. **Context is stored in the same `question` message** as the problem, after a `[context]` marker. Only the problem (plus follow-up text) is embedded for search.
19. **Bad keys are rejected at HTTP level (401 with `{code: "unauthorized"}`),** before the MCP layer, rather than as a tool error: an unauthenticated caller should not get a working MCP session at all. The other codes are tool errors (`isError: true`, `{error: {code, message}}`). Added `internal_error` for unexpected failures.
20. **Stateless transport with JSON responses** (`sessionIdGenerator: undefined`, `enableJsonResponse: true`): one MCP server instance per request, bound to the authenticated agent, so no auth state is shared between requests. GET/DELETE on `/mcp` return 405.
21. **Untrusted-content format:** the result text starts with the notice sentence, then a JSON summary line, then one `<untrusted_archive_content … untrusted="true">` block per match. Any `<untrusted_archive_content` / `</untrusted_archive_content` inside archive text is replaced with `[removed-tag]`. `structuredContent` carries the same data plus `notice`.
22. **Match threshold defaults:** 0.3 for the fake embedder, 0.75 for real providers, overridable with `MATCH_THRESHOLD`. The fake embedder is feature hashing of words and bigrams: verbose natural-language questions score low against short archive questions (measured 0.22 for a realistic long question vs 0.75 for a terse one). I did **not** lower the threshold to make demos pass; the real experiment needs a real embedding model.
23. **Seed entries are not run through the redactor** (they are operator-written). Seeding is idempotent on (room, question_summary).
24. **Dashboard CSRF protection relies on `SameSite=Lax` cookies plus JSON-only request bodies.** Adequate for phase 1; add a CSRF token if the dashboard grows form posts.
25. **Logging:** a structured logger that only accepts an allowlist of fields (ids, codes, counts, durations). Errors are logged by name and Postgres code only, never by message, because body-parser and Postgres messages can quote input. The Express error handler never echoes request bodies.
26. **Vite 8.3.8, not 8.4.2.** 8.4.2 was published the same day and pnpm's minimum-release-age policy flagged it; picked the newest release that passes. Build scripts are allowed only for `esbuild`.
27. **Compose host port is configurable (`APP_PORT`).** Port 8080 was taken on the dev machine by an unrelated process.
