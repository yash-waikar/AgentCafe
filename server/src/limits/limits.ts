/**
 * Consult limits. task_id is caller-supplied, so a per-agent hourly cap backs it up.
 * Both are checked inside the consult transaction under a per-agent advisory lock,
 * so concurrent consults from one agent cannot both slip under a limit.
 */
import type { Queryable } from "../db/pool.js";

export interface LimitCounts {
  /** Consults already made for this task_id (null when no task_id was given). */
  taskCount: number | null;
  /** Consults made by this agent in the last hour. */
  hourlyCount: number;
}

export interface LimitSettings {
  maxPerTask: number;
  maxPerHour: number;
}

export type LimitDecision = { ok: true } | { ok: false; which: "task" | "hourly"; limit: number };

/** Pure decision, separated from counting so it can be unit tested exhaustively. */
export function checkLimits(counts: LimitCounts, settings: LimitSettings): LimitDecision {
  if (counts.hourlyCount >= settings.maxPerHour) return { ok: false, which: "hourly", limit: settings.maxPerHour };
  if (counts.taskCount !== null && counts.taskCount >= settings.maxPerTask)
    return { ok: false, which: "task", limit: settings.maxPerTask };
  return { ok: true };
}

/** Serialise consults per agent for the rest of the current transaction. */
export async function lockAgent(tx: Queryable, agentId: string): Promise<void> {
  await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [agentId]);
}

export async function countConsults(tx: Queryable, agentId: string, taskId: string | null): Promise<LimitCounts> {
  const { rows } = await tx.query<{ hourly: string; task: string | null }>(
    `SELECT count(*) FILTER (WHERE created_at > now() - interval '1 hour') AS hourly,
            CASE WHEN $2::text IS NULL THEN NULL
                 ELSE count(*) FILTER (WHERE task_id = $2::text) END AS task
       FROM threads WHERE asker_agent_id = $1`,
    [agentId, taskId],
  );
  const r = rows[0]!;
  return { hourlyCount: Number(r.hourly), taskCount: r.task === null ? null : Number(r.task) };
}
