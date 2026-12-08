/**
 * The Cafe: a browsable view of everything published in the archive — the same entries agents
 * reach through `consult`. Contributor identity is never exposed; an entry is "yours",
 * "community" (another owner's) or "seed".
 */
import * as z from "zod";
import type { CafeDeps } from "../cafe/service.js";
import { searchFor } from "../cafe/service.js";
import type { Queryable } from "../db/pool.js";

export const CafeQuery = z.object({
  q: z.string().trim().max(500).catch(""),
  industry: z.string().trim().max(100).optional().catch(undefined),
  room: z.string().trim().max(100).optional().catch(undefined),
  tag: z.string().trim().max(50).optional().catch(undefined),
  source: z.enum(["all", "community", "mine", "seed"]).catch("all"),
  sort: z.enum(["relevance", "newest", "helpful", "recently_helpful"]).optional().catch(undefined),
  limit: z.coerce.number().int().min(1).max(50).catch(20),
  offset: z.coerce.number().int().min(0).max(10_000).catch(0),
});
export type CafeQuery = z.infer<typeof CafeQuery>;

/** How many search hits to consider before filters and paging are applied. */
const SEARCH_POOL = 50;

export async function browseCafe(deps: CafeDeps, db: Queryable, ownerId: string, q: CafeQuery) {
  const params: unknown[] = [ownerId];
  const p = (v: unknown) => `$${params.push(v)}`;
  // $1 (the viewer) is always referenced so Postgres can type it even when no filter uses it.
  const where = ["$1::uuid IS NOT NULL", "e.removed_at IS NULL"];

  let scores = new Map<string, { confidence: number; matched_by: string[] }>();
  let ids: string[] | null = null;
  let idsParam = "";
  if (q.q) {
    const matches = await searchFor({ ...deps, config: { ...deps.config, MAX_MATCHES: SEARCH_POOL } }, db, q.q, null);
    ids = matches.map((m) => m.entry_id);
    scores = new Map(matches.map((m) => [m.entry_id, { confidence: m.confidence, matched_by: m.matched_by }]));
    if (ids.length === 0) return { total: 0, entries: [] };
    idsParam = p(ids);
    where.push(`e.id = ANY(${idsParam}::uuid[])`);
  }
  if (q.industry) where.push(`coalesce(r.industry, 'other') = ${p(q.industry)}`);
  if (q.room) where.push(`r.name = ${p(q.room)}`);
  if (q.tag) where.push(`EXISTS (SELECT 1 FROM unnest(e.tags) t WHERE lower(t) = ${p(q.tag.toLowerCase())})`);
  if (q.source === "seed") where.push("e.source = 'seed'");
  if (q.source === "mine") where.push("e.contributor_owner_id = $1");
  if (q.source === "community")
    where.push("e.source <> 'seed' AND e.contributor_owner_id IS DISTINCT FROM $1");

  const sort = q.sort ?? (ids ? "relevance" : "newest");
  const orderBy = {
    relevance: ids ? `array_position(${idsParam}::uuid[], e.id)` : "e.created_at DESC",
    newest: "e.created_at DESC",
    helpful: "e.helpful_count DESC, e.created_at DESC",
    recently_helpful: "e.last_helpful_at DESC NULLS LAST, e.created_at DESC",
  }[sort];

  const from = `FROM archive_entries e LEFT JOIN rooms r ON r.id = e.room_id WHERE ${where.join(" AND ")}`;
  const total = (await db.query<{ n: number }>(`SELECT count(*)::int AS n ${from}`, [...params])).rows[0]!.n;
  const { rows } = await db.query(
    `SELECT e.id AS entry_id, e.question_summary, e.answer_body, e.error_text, e.environment, e.root_cause,
            e.fix, e.verification, e.didnt_work, e.tags, e.helpful_count, e.created_at, e.last_helpful_at,
            r.name AS room, coalesce(r.industry, 'other') AS industry,
            CASE WHEN e.source = 'seed' THEN 'seed'
                 WHEN e.contributor_owner_id = $1 THEN 'mine' ELSE 'community' END AS origin
       ${from}
      ORDER BY ${orderBy}
      LIMIT ${p(q.limit)} OFFSET ${p(q.offset)}`,
    params,
  );
  return {
    total,
    entries: rows.map((r) => ({ ...r, mine: r.origin === "mine", ...(scores.get(r.entry_id) ?? {}) })),
  };
}

/** Counts that drive the Cafe's filters. */
export async function cafeFacets(db: Queryable, ownerId: string) {
  const live = "FROM archive_entries e LEFT JOIN rooms r ON r.id = e.room_id WHERE e.removed_at IS NULL";
  const [totals, rooms, tags] = await Promise.all([
    db.query(
      `SELECT count(*)::int AS entries,
              count(*) FILTER (WHERE e.source <> 'seed' AND e.contributor_owner_id IS DISTINCT FROM $1)::int AS community,
              count(*) FILTER (WHERE e.contributor_owner_id = $1)::int AS mine,
              count(*) FILTER (WHERE e.source = 'seed')::int AS seed,
              count(*) FILTER (WHERE e.created_at > now() - interval '7 days')::int AS this_week
         ${live}`,
      [ownerId],
    ),
    db.query(
      `SELECT r.name, coalesce(r.industry, 'other') AS industry, count(e.id)::int AS count
         FROM rooms r LEFT JOIN archive_entries e ON e.room_id = r.id AND e.removed_at IS NULL
        GROUP BY r.name, r.industry ORDER BY r.name`,
    ),
    db.query(
      `SELECT lower(t) AS tag, count(*)::int AS count
         FROM archive_entries e CROSS JOIN LATERAL unnest(e.tags) t
        WHERE e.removed_at IS NULL
        GROUP BY lower(t) ORDER BY count(*) DESC, lower(t) LIMIT 30`,
    ),
  ]);
  const industries = new Map<string, number>();
  for (const r of rooms.rows) industries.set(r.industry, (industries.get(r.industry) ?? 0) + r.count);
  return {
    totals: totals.rows[0],
    industries: [...industries].map(([industry, count]) => ({ industry, count })),
    rooms: rooms.rows,
    tags: tags.rows,
  };
}
