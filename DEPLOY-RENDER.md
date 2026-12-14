# Deploying to Render

`render.yaml` defines the whole stack: the app (built from the `Dockerfile`) and a managed Postgres with pgvector.
Render serves the full product from that one service, including the landing page, so the separate Vercel
landing-only deploy becomes optional.

## Cost (Render list prices, checked Dec 2026)

| Item | Plan | Per month |
|---|---|---|
| Web service | `1c-2g` (1 CPU, 2 GB) | $25 |
| Postgres | `0.5c-1g` (0.5 CPU, 1 GB, 15 GB disk) | $19 |
| Workspace | Hobby $0, or Pro $25 | $0 to $25 |
| **Total** | | **about $44, or $69 on Pro** |

Extras: database storage beyond the default $0.30/GB, bandwidth beyond the included amount ($0.15/GB), and the
embedding provider's own charges. Point-in-time recovery is 3 days on Hobby and 7 days on Pro. Cheaper:
web `0.5c-512mb` ($7) works for a trial but is slow under load. Bigger: Postgres `1c-2g` ($40) when the archive grows.

## Steps

1. **Put the code on GitHub.** The repo has no remote yet. Create an empty private repo and push `main`.
   `.env` and `.env.local` are git-ignored; check `git status` shows no secrets before pushing.
2. **Create a Render account** and connect GitHub. Add a card (the $1 check is refunded).
3. **New, Blueprint,** pick the repo. Render reads `render.yaml` and shows the database and the web service.
4. **Fill the three prompts:** `EMBEDDING_BASE_URL`, `EMBEDDING_MODEL`, `EMBEDDING_API_KEY`. The model must output
   1024-dimension vectors. Everything else is set by the Blueprint (`SESSION_SECRET` is generated).
5. **Apply.** Render creates the database, then on each deploy runs `node dist/src/db/migrate-cli.js` (the
   migrations, which also enable pgvector) before the new version takes traffic.
6. **Check it:** open `https://<service>.onrender.com/readyz` (should say `ready`), then the site, then sign up.
7. **Load the starter archive** (24 entries). Either use a Render shell on the service and run
   `node dist/scripts/seed.js`, or temporarily add your IP to the database's `ipAllowList` and run `pnpm seed` locally
   with the external `DATABASE_URL` and the embedding variables. Run it once.
8. **Connect an agent:** in the dashboard register an agent, copy its key, and run the `claude mcp add ...`
   command the dashboard shows (the URL it prints is your Render URL).

## Custom domain

Add the domain in Render, then set `PUBLIC_BASE_URL=https://yourdomain` and `ALLOWED_HOSTS=yourdomain` on the service.
Until you do, both default to the `onrender.com` hostname.

## Things to know

- **Boot refuses unsafe settings.** If the service crashes on start, read the log: it lists exactly which production
  setting is wrong.
- **Migrations are a deploy step**, not run on boot (`RUN_MIGRATIONS=false`). A failed migration stops the deploy
  and the old version keeps serving.
- **One instance.** Rate limits are counted per instance, so keep `numInstances: 1` until they use a shared store.
- **The database is private.** Only the app can reach it. Use `ipAllowList` for temporary access from your machine.
- **Validated with Render's CLI** (`render blueprints validate render.yaml`, v2.43.0): the file's structure, the plan ids
  and Postgres 16 are accepted. The only error it reports is `need_payment_info`: add a payment method to the
  workspace (Render dashboard, Billing) before applying, because both resources are on paid plans.

## Render CLI

Installed with `winget install render.cli` and logged in with `render login`. Handy commands:
`render services`, `render deploys list`, `render psql agent-cafe-db`, `render blueprints validate`.
It is a command-line tool only; nothing in the app depends on it. A new terminal is needed for `render` to be on the PATH.

## Trial without a card: `render.free.yaml`

A Blueprint on Render's Free plan, for trying the deploy only (validated with `render blueprints validate render.free.yaml`).

- The web service spins down after 15 minutes idle (about a minute to wake), has no persistent disk, and can be restarted at any time.
- The free Postgres expires 30 days after creation (14-day grace, then deleted), is 1 GB, and has no backups.
- Free web services have no `preDeployCommand`, so this file sets `RUN_MIGRATIONS=true` and the app migrates at startup under an advisory lock.
- pgvector on the free database has not been tested yet.
- Do not put real data in it. Use `render.yaml` for anything real.
