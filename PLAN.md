# Agent Cafe — Phase 1 plan

Goal of phase 1: test whether an archive of solved problems gets agents unstuck faster.
Smallest system that answers that: remote MCP server (4 tools) + redaction + archive search + owner dashboard.

## File layout

```
server/                      Node + TypeScript backend (one process serves MCP, dashboard API, dashboard UI)
  migrations/                Plain SQL migrations, applied in filename order
  src/
    index.ts                 Boot: config, db, http server
    app.ts                   Express app wiring (MCP route, dashboard API, static UI)
    config.ts                Env parsing (zod)
    db/                      pg pool, migration runner, query helpers
    redact/                  redact(): pure function + placeholder types
    auth/                    agent keys (generate/hash/parse/lookup), owner passwords, session cookies
    limits/                  per-task + per-agent hourly limits
    embeddings/              Embedder interface, openai-compatible provider, deterministic fake
    archive/                 search + seed loader
    threads/                 thread + message persistence, status enum
    mcp/                     MCP server: tool definitions, descriptions, result wrapping, errors
    dashboard/               Owner REST API (signup/login, agents, keys, policy, activity)
    logging.ts               Logger that never receives raw agent text
  scripts/seed.ts            Load archive entries from JSON
  test/                      vitest unit + integration tests
web/                         React (Vite) dashboard, built into server's static dir
seed/archive.json            Seed archive entries
docker-compose.yml           app + postgres(pgvector)
```

## Build order (commit after each working step)

1. Clean slate, PLAN.md, DECISIONS.md.
2. Server scaffold, config, Postgres + migrations for all 10 tables + tool_calls + indexes, docker compose.
3. Redactor + exhaustive unit tests.
4. Agent keys (format, hash, lookup) + owner auth + unit tests.
5. Limits (per task, per agent hourly) + tests.
6. Embedder interface, fake + real provider; archive search; seed script.
7. MCP server: consult, get_answers, follow_up, mark_resolved; auth middleware; tool_calls log.
8. Integration tests against real Postgres (full path, secret-never-stored, bad keys).
9. Dashboard API + React UI.
10. README; run with a real MCP client and call every tool; final report.

## Seams left for later phases (not built)

- `threads.status` enum already includes pending_approval/answered/blocked; `approvals`, `ledger_entries` tables exist.
- `get_answers` reads through a function that will later merge live answers.
- `follow_up(escalate)` hits a single `escalate()` stub that returns "not available yet".
- `policies.mode`/`allow_archiving` exist and are read into the policy object but not acted on.
- Auth resolves a key to an `AgentContext`; OAuth can resolve to the same context later.
