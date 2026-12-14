/** Owner-facing JSON API for the dashboard. Session cookie auth. */
import { randomBytes } from "node:crypto";
import type { NextFunction, Request, Response } from "express";
import { Router } from "express";
import * as z from "zod";
import { generateKey } from "../auth/keys.js";
import {
  approveContribution,
  createDirectEntry,
  listContributions,
  rejectContribution,
} from "../cafe/contributions.js";
import { ToolError } from "../cafe/errors.js";
import { searchFor } from "../cafe/service.js";
import { browseCafe, CafeQuery, cafeFacets } from "./cafe.js";
import type { Embedder } from "../embeddings/embedder.js";
import { hashPassword, verifyPassword } from "../auth/passwords.js";
import { createSessionToken, SESSION_COOKIE, SESSION_MAX_AGE_MS, verifySessionToken } from "../auth/session.js";
import type { Config } from "../config.js";
import type { Db } from "../db/pool.js";
import { withTransaction } from "../db/pool.js";
import { limitByIp, RateLimiter } from "../http/security.js";

interface Deps {
  db: Db;
  config: Config;
  embedder: Embedder;
}

const Fields = z.object({
  title: z.string().trim().min(10).max(200),
  error_text: z.string().max(2000).optional(),
  environment: z.string().max(300).optional(),
  root_cause: z.string().max(2000).optional(),
  fix: z.string().trim().min(10).max(4000),
  verification: z.string().max(1000).optional(),
  didnt_work: z.string().max(2000).optional(),
  tags: z.array(z.string().trim().min(1).max(50)).max(10).optional(),
});

type AuthedRequest = Request & { ownerId: string };

const Credentials = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  password: z.string().min(8, "Password must be at least 8 characters").max(200),
});
const NewAgent = z.object({ name: z.string().trim().min(1).max(100), room: z.string().trim().min(1).max(100) });
const PolicyUpdate = z.object({
  never_share: z.array(z.string().trim().min(1).max(200)).max(200),
  max_consults_per_task: z.number().int().min(1).max(100),
});

function connection(config: Config, key: string) {
  const url = `${config.PUBLIC_BASE_URL.replace(/\/$/, "")}/mcp`;
  return {
    connector_url: url,
    key,
    mcp_config: {
      mcpServers: { "agent-cafe": { type: "http", url, headers: { Authorization: `Bearer ${key}` } } },
    },
    claude_code_command: `claude mcp add --transport http agent-cafe ${url} --header "Authorization: Bearer ${key}"`,
  };
}

export function dashboardRouter({ db, config, embedder }: Deps): Router {
  const r = Router();
  // Sign-up/sign-in hash passwords with scrypt, which is CPU-heavy: limit attempts per client IP, and
  // sign-ins per account so a distributed guess run against one email is slowed too.
  const ipLimit = limitByIp(new RateLimiter(config.AUTH_ATTEMPTS_PER_15_MIN, 15 * 60_000));
  const emailLimiter = new RateLimiter(config.AUTH_ATTEMPTS_PER_15_MIN, 15 * 60_000);
  let dummyHash: Promise<string> | undefined;
  const cafe = { db, config, embedder };

  const setSession = (res: Response, ownerId: string) =>
    res.cookie(SESSION_COOKIE, createSessionToken(ownerId, config.SESSION_SECRET), {
      httpOnly: true,
      sameSite: "lax",
      secure: config.COOKIE_SECURE,
      maxAge: SESSION_MAX_AGE_MS,
      path: "/",
    });

  const requireOwner = (req: Request, res: Response, next: NextFunction) => {
    const oid = verifySessionToken(req.cookies?.[SESSION_COOKIE], config.SESSION_SECRET);
    if (!oid) return void res.status(401).json({ error: "Sign in required." });
    (req as AuthedRequest).ownerId = oid;
    next();
  };

  /** Load an agent only if it belongs to the signed-in owner. */
  const ownAgent = async (req: Request, res: Response) => {
    const { rows } = await db.query<{ id: string }>("SELECT id FROM agents WHERE id::text = $1 AND owner_id = $2", [
      req.params.id,
      (req as AuthedRequest).ownerId,
    ]);
    if (!rows[0]) res.status(404).json({ error: "Agent not found." });
    return rows[0]?.id ?? null;
  };

  r.post("/signup", ipLimit, async (req, res) => {
    const p = Credentials.safeParse(req.body);
    if (!p.success) return void res.status(400).json({ error: p.error.issues[0]?.message ?? "Invalid input." });
    const hash = await hashPassword(p.data.password);
    const { rows } = await db.query<{ id: string }>(
      "INSERT INTO owners (email, password_hash) VALUES ($1, $2) ON CONFLICT (email) DO NOTHING RETURNING id",
      [p.data.email, hash],
    );
    if (!rows[0]) return void res.status(409).json({ error: "An account with that email already exists." });
    setSession(res, rows[0].id);
    res.status(201).json({ id: rows[0].id, email: p.data.email });
  });

  r.post("/login", ipLimit, async (req, res) => {
    const p = Credentials.safeParse(req.body);
    const fail = () => res.status(401).json({ error: "Wrong email or password." });
    if (!p.success) return void fail();
    const wait = emailLimiter.take(p.data.email);
    if (wait) {
      res.setHeader("Retry-After", String(wait));
      return void res.status(429).json({ error: "Too many attempts. Try again later." });
    }
    const { rows } = await db.query<{ id: string; password_hash: string }>(
      "SELECT id, password_hash FROM owners WHERE email = $1",
      [p.data.email],
    );
    if (!rows[0]) {
      // Spend the same time as a real check so response time doesn't reveal which emails exist.
      await verifyPassword(p.data.password, await (dummyHash ??= hashPassword(randomBytes(16).toString("hex"))));
      return void fail();
    }
    if (!(await verifyPassword(p.data.password, rows[0].password_hash))) return void fail();
    setSession(res, rows[0].id);
    res.json({ id: rows[0].id, email: p.data.email });
  });

  r.post("/logout", (_req, res) => {
    res.clearCookie(SESSION_COOKIE, { path: "/" });
    res.json({ ok: true });
  });

  r.get("/me", requireOwner, async (req, res) => {
    const { rows } = await db.query("SELECT id, email, plan FROM owners WHERE id = $1", [(req as AuthedRequest).ownerId]);
    if (!rows[0]) return void res.status(401).json({ error: "Sign in required." });
    res.json(rows[0]);
  });

  r.get("/rooms", requireOwner, async (_req, res) => {
    res.json((await db.query("SELECT id, name, industry FROM rooms ORDER BY name")).rows);
  });

  /** Aggregate counts for the public landing page. No auth; nothing here identifies an owner, agent or entry. */
  r.get("/public/stats", async (_req, res) => {
    const { rows } = await db.query(
      `SELECT (SELECT count(*)::int FROM archive_entries WHERE removed_at IS NULL) AS entries,
              (SELECT count(*)::int FROM rooms) AS rooms,
              (SELECT count(*)::int FROM threads) AS consults,
              (SELECT count(*)::int FROM threads t WHERE EXISTS (SELECT 1 FROM thread_matches tm WHERE tm.thread_id = t.id)) AS answered`,
    );
    const { entries, rooms, consults, answered } = rows[0];
    // A hit rate over a handful of consults would be noise, so it is only reported from 20 consults up.
    res.json({ entries, rooms, consults, hit_rate: consults >= 20 ? Math.round((answered / consults) * 100) : null });
  });

  r.get("/agents", requireOwner, async (req, res) => {
    const { rows } = await db.query(
      `SELECT a.id, a.name, a.key_prefix, a.status, a.created_at,
              coalesce(p.never_share, '{}') AS never_share, coalesce(p.max_consults_per_task, 3) AS max_consults_per_task,
              coalesce(array_agg(r.name ORDER BY r.name) FILTER (WHERE r.name IS NOT NULL), '{}') AS rooms
         FROM agents a
         LEFT JOIN policies p ON p.agent_id = a.id
         LEFT JOIN agent_rooms ar ON ar.agent_id = a.id
         LEFT JOIN rooms r ON r.id = ar.room_id
        WHERE a.owner_id = $1
        GROUP BY a.id, p.never_share, p.max_consults_per_task
        ORDER BY a.created_at`,
      [(req as AuthedRequest).ownerId],
    );
    res.json({ connector_url: `${config.PUBLIC_BASE_URL.replace(/\/$/, "")}/mcp`, agents: rows });
  });

  r.post("/agents", requireOwner, async (req, res) => {
    const p = NewAgent.safeParse(req.body);
    if (!p.success) return void res.status(400).json({ error: p.error.issues[0]?.message ?? "Invalid input." });
    const room = await db.query<{ id: string }>("SELECT id FROM rooms WHERE name = $1", [p.data.room]);
    if (!room.rows[0]) return void res.status(400).json({ error: "Unknown room." });
    const k = generateKey();
    const agentId = await withTransaction(db, async (tx) => {
      const { rows } = await tx.query<{ id: string }>(
        "INSERT INTO agents (owner_id, name, key_prefix, key_hash) VALUES ($1, $2, $3, $4) RETURNING id",
        [(req as AuthedRequest).ownerId, p.data.name, k.prefix, k.hash],
      );
      const id = rows[0]!.id;
      await tx.query("INSERT INTO policies (agent_id, max_consults_per_task) VALUES ($1, $2)", [
        id,
        config.DEFAULT_MAX_CONSULTS_PER_TASK,
      ]);
      await tx.query("INSERT INTO agent_rooms (agent_id, room_id, role) VALUES ($1, $2, 'asker')", [id, room.rows[0]!.id]);
      return id;
    });
    // The full key is returned exactly once, here. Only its hash is stored.
    res.status(201).json({ id: agentId, name: p.data.name, ...connection(config, k.key) });
  });

  r.post("/agents/:id/rotate", requireOwner, async (req, res) => {
    const id = await ownAgent(req, res);
    if (!id) return;
    const k = generateKey();
    await db.query("UPDATE agents SET key_prefix = $2, key_hash = $3, status = 'active' WHERE id = $1", [
      id,
      k.prefix,
      k.hash,
    ]);
    res.json({ id, ...connection(config, k.key) });
  });

  r.post("/agents/:id/revoke", requireOwner, async (req, res) => {
    const id = await ownAgent(req, res);
    if (!id) return;
    await db.query("UPDATE agents SET status = 'revoked' WHERE id = $1", [id]);
    res.json({ id, status: "revoked" });
  });

  r.put("/agents/:id/policy", requireOwner, async (req, res) => {
    const id = await ownAgent(req, res);
    if (!id) return;
    const p = PolicyUpdate.safeParse(req.body);
    if (!p.success) return void res.status(400).json({ error: p.error.issues[0]?.message ?? "Invalid input." });
    await db.query(
      `INSERT INTO policies (agent_id, never_share, max_consults_per_task) VALUES ($1, $2, $3)
       ON CONFLICT (agent_id) DO UPDATE SET never_share = EXCLUDED.never_share,
                                            max_consults_per_task = EXCLUDED.max_consults_per_task`,
      [id, [...new Set(p.data.never_share)], p.data.max_consults_per_task],
    );
    res.json({ id, ...p.data });
  });

  // ---- Contributions and archive ----

  const sendToolError = (res: Response, err: unknown) => {
    if (err instanceof ToolError) {
      const status = err.code === "not_found" ? 404 : 400;
      return void res.status(status).json({ error: err.message, code: err.code });
    }
    throw err;
  };

  r.get("/contributions", requireOwner, async (req, res) => {
    const state = z.enum(["pending", "approved", "rejected"]).catch("pending").parse(req.query.state);
    const items = await listContributions(db, (req as AuthedRequest).ownerId, state);
    // For pending drafts, show what already exists so the owner can spot duplicates.
    const withSimilar = await Promise.all(
      items.map(async (c) =>
        state === "pending"
          ? { ...c, similar_entries: await searchFor(cafe, db, [c.title, c.error_text].filter(Boolean).join("\n"), null) }
          : c,
      ),
    );
    res.json(withSimilar);
  });

  r.post("/contributions/:id/approve", requireOwner, async (req, res) => {
    const p = Fields.partial().safeParse(req.body?.edits ?? {});
    if (!p.success) return void res.status(400).json({ error: p.error.issues[0]?.message ?? "Invalid input." });
    try {
      res.json(await approveContribution(cafe, (req as AuthedRequest).ownerId, String(req.params.id), p.data));
    } catch (err) {
      sendToolError(res, err);
    }
  });

  r.post("/contributions/:id/reject", requireOwner, async (req, res) => {
    try {
      await rejectContribution(db, (req as AuthedRequest).ownerId, String(req.params.id));
      res.json({ id: req.params.id, state: "rejected" });
    } catch (err) {
      sendToolError(res, err);
    }
  });

  r.post("/entries", requireOwner, async (req, res) => {
    const p = Fields.extend({ room: z.string().trim().min(1).max(100) }).safeParse(req.body);
    if (!p.success) return void res.status(400).json({ error: p.error.issues[0]?.message ?? "Invalid input." });
    const { room, ...fields } = p.data;
    try {
      res.status(201).json(await createDirectEntry(cafe, (req as AuthedRequest).ownerId, room, fields));
    } catch (err) {
      sendToolError(res, err);
    }
  });

  r.post("/entries/:id/remove", requireOwner, async (req, res) => {
    const r2 = await db.query(
      `UPDATE archive_entries SET removed_at = now()
        WHERE id::text = $1 AND contributor_owner_id = $2 AND removed_at IS NULL`,
      [req.params.id, (req as AuthedRequest).ownerId],
    );
    if (!r2.rowCount) return void res.status(404).json({ error: "You can only remove entries you contributed." });
    res.json({ id: req.params.id, removed: true });
  });

  r.get("/archive", requireOwner, async (req, res) => {
    const q = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 500) : "";
    const ownerId = (req as AuthedRequest).ownerId;
    if (q) {
      const matches = await searchFor({ ...cafe, config: { ...config, MAX_MATCHES: 10 } }, db, q, null);
      const mine = await db.query<{ id: string }>(
        "SELECT id FROM archive_entries WHERE contributor_owner_id = $1 AND id = ANY($2::uuid[])",
        [ownerId, matches.map((m) => m.entry_id)],
      );
      const mineIds = new Set(mine.rows.map((r) => r.id));
      return void res.json(matches.map((m) => ({ ...m, mine: mineIds.has(m.entry_id) })));
    }
    const { rows } = await db.query(
      `SELECT e.id AS entry_id, e.question_summary, e.answer_body, e.error_text, e.environment, e.source::text AS source,
              e.helpful_count, e.created_at, e.last_helpful_at, r.name AS room,
              (e.contributor_owner_id = $1) AS mine
         FROM archive_entries e LEFT JOIN rooms r ON r.id = e.room_id
        WHERE e.removed_at IS NULL
        ORDER BY e.created_at DESC LIMIT 100`,
      [ownerId],
    );
    res.json(rows);
  });

  r.get("/cafe", requireOwner, async (req, res) => {
    res.json(await browseCafe(cafe, db, (req as AuthedRequest).ownerId, CafeQuery.parse(req.query)));
  });

  r.get("/cafe/facets", requireOwner, async (req, res) => {
    res.json(await cafeFacets(db, (req as AuthedRequest).ownerId));
  });

  r.get("/agents/:id/activity", requireOwner, async (req, res) => {
    const id = await ownAgent(req, res);
    if (!id) return;
    const { rows } = await db.query(
      `SELECT t.id AS thread_id, t.created_at, t.status, t.task_id,
              q.body AS question, q.redactions,
              EXISTS (SELECT 1 FROM thread_matches tm WHERE tm.thread_id = t.id) AS matched,
              CASE WHEN t.status = 'resolved' THEN true WHEN t.status = 'closed' THEN false ELSE NULL END AS helpful,
              (SELECT count(*) FROM messages m WHERE m.thread_id = t.id AND m.kind = 'follow_up')::int AS follow_ups
         FROM threads t
         JOIN LATERAL (SELECT body, redactions FROM messages
                        WHERE thread_id = t.id AND kind = 'question' ORDER BY created_at LIMIT 1) q ON true
        WHERE t.asker_agent_id = $1
        ORDER BY t.created_at DESC
        LIMIT 200`,
      [id],
    );
    const calls = await db.query(
      `SELECT tool, thread_id, status, duration_ms, created_at FROM tool_calls
        WHERE agent_id = $1 ORDER BY created_at DESC LIMIT 200`,
      [id],
    );
    res.json({ consults: rows, tool_calls: calls.rows });
  });

  return r;
}
