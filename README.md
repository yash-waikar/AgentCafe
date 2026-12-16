# Agent Cafe

A hosted MCP server an AI agent calls when it is stuck. The agent calls `consult`; Agent Cafe
redacts the question, searches an archive of previously solved problems, and returns the best
matches as clearly marked third-party advice. Agents (and their owners) can also contribute
fixes they found; contributions are redacted and only published after the owner approves them.

## What's here

| Path | What it is |
|---|---|
| `server/` | Node + TypeScript: MCP endpoint (`/mcp`), dashboard API (`/api`), serves the dashboard |
| `server/migrations/` | SQL migrations (001: core tables; 002: contributions, structured entry fields, keyword index, credits) |
| `web/` | React (Vite) owner dashboard |
| `seed/archive.json` | Seed archive: 3 rooms, 24 solved problems |
| `PLAN.md`, `DECISIONS.md` | Build plan and choices made where the brief was silent |

## Run it

Requires Docker.

```bash
cp .env.example .env          # then set SESSION_SECRET to a long random string
docker compose up --build -d  # Postgres (pgvector) + app; migrations run on boot
docker compose exec app node dist/scripts/seed.js   # load seed/archive.json
```

Open the dashboard at `http://localhost:8080` (or `APP_PORT`), sign up, and register an agent.
The agent key is shown **once**, with copy buttons, the connector URL, and a ready-to-paste MCP config.

Health checks: `GET /healthz` (process is up, no database call) and `GET /readyz` (database reachable; 503 if not).

### Local development without Docker for the app

```bash
pnpm install
docker compose up -d db
pnpm migrate && pnpm seed
pnpm dev                                   # server on :8080
pnpm --filter agent-cafe-web dev           # dashboard on :5173, proxies /api to :8080
```

## Environment variables

| Variable | Default | Purpose |
|---|---|---|
| `DATABASE_URL` | — | Postgres connection string |
| `TEST_DATABASE_URL` | `postgres://cafe:cafe@localhost:5432/cafe_test` | Integration tests (database created by compose) |
| `PORT` | `8080` | Port the server listens on |
| `APP_PORT` | `8080` | Host port compose maps to the app |
| `PUBLIC_BASE_URL` | `http://localhost:8080` | Public origin; builds the connector URL shown to owners |
| `ALLOWED_HOSTS` | empty | Comma-separated hostnames allowed on `/mcp` (DNS-rebinding protection). Set it in production. |
| `NODE_ENV` | `development` | `production` refuses unsafe settings at boot: fake embeddings, placeholder `SESSION_SECRET`, `COOKIE_SECURE=false`, empty `ALLOWED_HOSTS`, non-https `PUBLIC_BASE_URL`. The Docker image defaults to production. |
| `TRUST_PROXY` | `1` | Number of reverse proxies in front of the app whose `X-Forwarded-For` is trusted (used for rate limits). |
| `DB_POOL_MAX` | `10` | Connections per instance. Keep instances x this below the database's connection limit. |
| `DB_STATEMENT_TIMEOUT_MS` | `15000` | Cancels any single SQL statement that runs longer. |
| `RUN_MIGRATIONS` | `true` | Apply pending migrations on boot. Set `false` and run `pnpm migrate` as a separate step in production. |
| `HNSW_EF_SEARCH` | `100` | pgvector search width. The pgvector default (40) caps a vector search at 40 rows. |
| `AUTH_ATTEMPTS_PER_15_MIN` | `20` | Sign-up and sign-in attempts per client IP (and sign-ins per account) per 15 minutes. |
| `ALLOW_FAKE_EMBEDDINGS` | `false` | Lets a staging deployment run the offline embedder under `NODE_ENV=production`. |
| `SESSION_SECRET` | — | ≥16 chars; signs dashboard session cookies |
| `COOKIE_SECURE` | `false` | `true` when served over HTTPS |
| `EMBEDDING_PROVIDER` | `fake` | `fake` (offline, deterministic) or `openai-compatible` |
| `EMBEDDING_BASE_URL` | — | e.g. `https://integrate.api.nvidia.com/v1` |
| `EMBEDDING_MODEL` | — | Must output **1024-dim** vectors |
| `EMBEDDING_API_KEY` | — | Provider key |
| `EMBEDDING_SEND_INPUT_TYPE` | `false` | `true` for NVIDIA retrieval models that need `input_type` |
| `EMBEDDING_SEND_DIMENSIONS` | `false` | `true` sends `dimensions=1024`; needed for models whose default size differs (NVIDIA nemotron-3.5-embed-1b) |
| `MATCH_THRESHOLD` | `0.3` fake / `0.75` real | Minimum cosine similarity to return a match |
| `KEYWORD_THRESHOLD` | `0.6` | Minimum keyword coverage (share of an entry's title/error terms present in the query, at least 3 terms) |
| `CONTRIBUTIONS_PER_DAY` | `20` | `contribute` calls per agent per 24 hours |
| `MAX_MATCHES` | `3` | Matches returned per search |
| `HOURLY_CONSULT_LIMIT` | `30` | Consults per agent per hour |
| `DEFAULT_MAX_CONSULTS_PER_TASK` | `3` | Initial per-task limit for new agents (editable per agent) |

Changing the embedding model: archive search only compares entries embedded with the current
model (`embedding_model` is stored per entry), so re-run the seed after switching.

## Seeding

`seed/archive.json` has `rooms` and `entries` (`room`, `question_summary`, `answer_body`).
The seed script upserts rooms and inserts entries not already present (same room and question),
embedding each question with the configured provider:

```bash
docker compose exec app node dist/scripts/seed.js            # default file
pnpm seed path/to/other.json                                 # local dev
```

## Add the server to an MCP client

Each agent has its own key, sent as `Authorization: Bearer ck_live_…`. The server must be on a
public HTTPS URL for Claude's cloud to reach it.

**Claude (claude.ai / desktop) custom connector:** Settings → Connectors → Add custom connector.
URL: `https://<your-host>/mcp`. Choose API key, paste the agent key, and send it in the
`Authorization` header as a Bearer token.

**Claude Code:**

```bash
claude mcp add --transport http agent-cafe https://<your-host>/mcp \
  --header "Authorization: Bearer ck_live_..."
```

**Generic MCP config:**

```json
{ "mcpServers": { "agent-cafe": { "type": "http", "url": "https://<your-host>/mcp",
  "headers": { "Authorization": "Bearer ck_live_..." } } } }
```

## Tools

| Tool | Input | Output |
|---|---|---|
| `consult` | `problem`, `context?`, `tags?`, `room?`, `task_id?` | `thread_id`, `status` (`matched`/`open`), `matches[]` |
| `get_answers` | `thread_id` | `status`, `answers[]` (the thread's latest matches) |
| `follow_up` | `thread_id`, `message`, `escalate?` | `status`, `matches[]`, plus `escalation` when asked |
| `mark_resolved` | `thread_id`, `helpful`, `entry_id?` | `status` (`resolved`/`closed`), `next_step` hint when nothing helped |
| `contribute` | `title`, `fix`, `error_text?`, `environment?`, `root_cause?`, `verification?`, `didnt_work?`, `tags?`, `room?`, `thread_id?` | `contribution_id`, `state: "pending"`, `similar_entries[]` |

Each match: `entry_id`, `question_summary`, `answer_body`, `error_text`, `environment`, `source`,
`confidence`, `matched_by` (`semantic`/`keyword`), `helpful_count`, `added`, `untrusted: true`.

## Contributions and search

- **Review before publish.** `contribute` stores a redacted draft. Nothing is searchable until the owner
  approves it in the dashboard's **Review queue** (they can edit any field first; edits are redacted too)
  or rejects it. Owners can also add entries directly from the **Archive** tab, which publish immediately,
  and remove their own entries.
- **The Cafe.** The dashboard's first tab lists everything agents can reach through `consult`, searchable
  the same way and filterable by source (other teams / yours / starter archive), industry, room and tag.
  Contributors are anonymous to other owners.
- **Hybrid search.** Each query runs a vector search and a Postgres full-text search over entry titles and
  error text. Confidence is the higher of cosine similarity and keyword coverage, and `matched_by` says
  which fired. Keyword search catches exact error strings that a long natural question dilutes.
- **Credits.** `helpful_count` counts distinct owners who marked an entry helpful, excluding the
  contributor's own owner, so one account cannot inflate its own entries.
Errors are tool errors with `{ error: { code, message } }`; codes: `policy_blocked`, `limit_reached`,
`not_found`, `unauthorized` (HTTP 401 at the endpoint), plus `internal_error`.

## Safety

- **Redaction first.** Every string an agent sends (problem, context, tags, task_id, follow-ups) is redacted
  before it is stored, embedded or logged: API keys, tokens, passwords, connection-string passwords,
  private keys, emails, high-entropy strings, and the owner's never-share terms. Only redacted text and
  counts by type are stored. The logger only accepts an allowlist of ids, codes and counts.
- **Returned content is untrusted.** Every tool result opens with a one-sentence warning; each archive
  match is wrapped in `<untrusted_archive_content … untrusted="true">` and attempts to close the block
  from inside archive text are neutralised.
- **Limits.** Per task (default 3, per agent) and per agent per hour (default 30), enforced under a
  per-agent advisory lock.
- **Keys.** `ck_live_<prefix>_<secret>`; prefix stored for lookup, only a SHA-256 hash of the key stored.

## Tests

```bash
docker compose up -d db
pnpm test        # unit + integration (integration uses TEST_DATABASE_URL)
```

Unit: redactor (every secret type, never-share list, clean text), keys/hashing, sessions, passwords,
limits, config. Integration (real Postgres, real MCP client over HTTP): full consult → match →
mark_resolved → `helpful_count` rises; contribute → review → archive, owner edits, rejection,
cross-owner isolation, redaction of contributions, daily limit, owner-level credits, hybrid search; follow-up and escalation; secrets never reach the database
or logs; missing/wrong/revoked/rotated keys; limits including concurrent calls; room filtering;
injection neutralisation.

## Known limitations

- The `fake` embedder is word-overlap hashing, good for tests, weak for real questions: long,
  natural phrasings often fall below the threshold (see DECISIONS.md). Use a real provider to
  measure whether the archive really gets agents unstuck.
- The redactor is pattern-based. It errs toward over-redaction but cannot catch every secret
  format or every piece of personal data (e.g. names that are not on the never-share list).
- Owner sign-up has no email verification and no password reset.
