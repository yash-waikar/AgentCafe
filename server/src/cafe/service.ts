/**
 * The four phase-1 operations, independent of MCP transport details.
 *
 * Invariant: every agent-supplied string goes through redact() before it is stored,
 * embedded, searched or logged. Raw input never leaves the top of each function.
 */
import type { ArchiveMatch } from "../archive/search.js";
import { searchArchive } from "../archive/search.js";
import type { AgentContext } from "../auth/agentAuth.js";
import type { Config } from "../config.js";
import type { Db, Queryable } from "../db/pool.js";
import { withTransaction } from "../db/pool.js";
import type { Embedder } from "../embeddings/embedder.js";
import { checkLimits, countConsults, lockAgent } from "../limits/limits.js";
import type { RedactionCounts } from "../redact/redact.js";
import { isEffectivelyEmpty, mergeCounts, redact } from "../redact/redact.js";
import { ToolError } from "./errors.js";
import type {
  AnswersResult,
  ConsultInput,
  ConsultResult,
  FollowUpInput,
  FollowUpResult,
  MarkResolvedInput,
  MarkResolvedResult,
  ThreadStatus,
} from "./types.js";

export interface CafeDeps {
  db: Db;
  embedder: Embedder;
  config: Config;
}

/** Separates the problem from its context inside the stored question body. */
export const CONTEXT_MARKER = "\n\n[context]\n";
export const MAX_FOLLOW_UPS_PER_THREAD = 5;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const CONTRIBUTE_HINT =
  "If you go on to solve this problem yourself, call contribute with this thread_id to propose the fix as an " +
  "archive entry (your owner reviews it before it is published).";

/**
 * Record that an owner's agent found an entry helpful. helpful_count = distinct owners who credited it,
 * not counting the owner who contributed it, so nobody can vouch for their own entries.
 */
export async function creditEntry(tx: Queryable, entryId: string, threadId: string, ownerId: string): Promise<void> {
  await tx.query(
    "INSERT INTO entry_credits (entry_id, thread_id, owner_id) VALUES ($1, $2, $3) ON CONFLICT DO NOTHING",
    [entryId, threadId, ownerId],
  );
  await tx.query(
    `UPDATE archive_entries e
        SET helpful_count = (SELECT count(DISTINCT c.owner_id) FROM entry_credits c
                              WHERE c.entry_id = e.id AND c.owner_id IS DISTINCT FROM e.contributor_owner_id),
            last_helpful_at = CASE WHEN e.contributor_owner_id IS DISTINCT FROM $2 THEN now() ELSE e.last_helpful_at END
      WHERE e.id = $1`,
    [entryId, ownerId],
  );
}

/** Live responders: not available. */
export function escalate(): { available: false; message: string } {
  return {
    available: false,
    message:
      "Live responders are not available yet. Only the archive of solved problems can be searched; try rephrasing with more detail in a follow_up.",
  };
}

function redactor(ctx: AgentContext) {
  return (s: string) => redact(s, { neverShare: ctx.policy.neverShare });
}

export async function searchFor(
  deps: CafeDeps,
  db: Queryable,
  text: string,
  roomId: string | null,
): Promise<ArchiveMatch[]> {
  const [vector] = await deps.embedder.embed([text], "query");
  return searchArchive(db, {
    vector: vector!,
    text,
    embeddingModel: deps.embedder.model,
    roomId,
    threshold: deps.config.matchThreshold,
    keywordThreshold: deps.config.KEYWORD_THRESHOLD,
    limit: deps.config.MAX_MATCHES,
  });
}

async function saveMatches(tx: Queryable, threadId: string, round: number, matches: ArchiveMatch[]): Promise<void> {
  for (const [rank, m] of matches.entries()) {
    await tx.query(
      `INSERT INTO thread_matches (thread_id, entry_id, round, confidence, rank, matched_by)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [threadId, m.entry_id, round, m.confidence, rank, m.matched_by],
    );
  }
}

async function loadOwnThread(
  db: Queryable,
  ctx: AgentContext,
  threadId: string,
  forUpdate = false,
): Promise<{ id: string; status: ThreadStatus; room_id: string | null }> {
  if (!UUID_RE.test(threadId)) throw new ToolError("not_found", "No thread with that thread_id exists for this agent.");
  const { rows } = await db.query<{ id: string; status: ThreadStatus; room_id: string | null }>(
    `SELECT id, status, room_id FROM threads WHERE id = $1 AND asker_agent_id = $2${forUpdate ? " FOR UPDATE" : ""}`,
    [threadId, ctx.agentId],
  );
  // Another agent's thread is reported as not found, so thread ids cannot be probed.
  if (!rows[0]) throw new ToolError("not_found", "No thread with that thread_id exists for this agent.");
  return rows[0];
}

async function resolveRoom(db: Queryable, ctx: AgentContext, roomName: string | undefined): Promise<string | null> {
  if (roomName === undefined || roomName.trim() === "") return null;
  const { rows } = await db.query<{ id: string; member: boolean }>(
    `SELECT r.id, EXISTS (SELECT 1 FROM agent_rooms ar WHERE ar.room_id = r.id AND ar.agent_id = $2) AS member
       FROM rooms r WHERE lower(r.name) = lower($1)`,
    [roomName.trim(), ctx.agentId],
  );
  if (!rows[0]) throw new ToolError("not_found", "That room does not exist. Omit room to search the whole archive.");
  if (!rows[0].member)
    throw new ToolError("policy_blocked", "This agent is not a member of that room. Omit room or ask the owner to add it.");
  return rows[0].id;
}

export async function consult(deps: CafeDeps, ctx: AgentContext, input: ConsultInput): Promise<ConsultResult> {
  const r = redactor(ctx);
  const problem = r(input.problem);
  const context = input.context ? r(input.context) : null;
  const tags = (input.tags ?? []).map((t) => r(t).text);
  const taskId = input.task_id ? r(input.task_id).text : null;
  const redactions: RedactionCounts = mergeCounts(problem.counts, context?.counts ?? {});

  if (isEffectivelyEmpty(problem.text)) {
    throw new ToolError(
      "policy_blocked",
      "Nothing is left of the problem after removing secrets and private terms. Describe the problem without them.",
    );
  }

  return withTransaction(deps.db, async (tx) => {
    const roomId = await resolveRoom(tx, ctx, input.room);

    await lockAgent(tx, ctx.agentId);
    const decision = checkLimits(await countConsults(tx, ctx.agentId, taskId), {
      maxPerTask: ctx.policy.maxConsultsPerTask,
      maxPerHour: deps.config.HOURLY_CONSULT_LIMIT,
    });
    if (!decision.ok) {
      throw new ToolError(
        "limit_reached",
        decision.which === "task"
          ? `This task has used its ${decision.limit} consults. Keep working on it yourself or mark an earlier thread resolved.`
          : `This agent has reached its limit of ${decision.limit} consults per hour. Try again later.`,
      );
    }

    const matches = await searchFor(deps, tx, problem.text, roomId);
    const status: ThreadStatus = matches.length > 0 ? "matched" : "open";
    const { rows } = await tx.query<{ id: string }>(
      `INSERT INTO threads (asker_agent_id, room_id, task_id, tags, status) VALUES ($1, $2, $3, $4, $5) RETURNING id`,
      [ctx.agentId, roomId, taskId, tags, status],
    );
    const threadId = rows[0]!.id;
    const body = context ? `${problem.text}${CONTEXT_MARKER}${context.text}` : problem.text;
    await tx.query(
      `INSERT INTO messages (thread_id, author_agent_id, kind, body, redactions) VALUES ($1, $2, 'question', $3, $4)`,
      [threadId, ctx.agentId, body, JSON.stringify(redactions)],
    );
    await saveMatches(tx, threadId, 0, matches);
    return { thread_id: threadId, status, matches };
  });
}

/** Phase 2 seam: will also merge live answers. */
export async function getAnswers(deps: CafeDeps, ctx: AgentContext, threadId: string): Promise<AnswersResult> {
  const thread = await loadOwnThread(deps.db, ctx, threadId);
  const { rows } = await deps.db.query<{
    entry_id: string;
    question_summary: string;
    answer_body: string;
    error_text: string | null;
    environment: string | null;
    source: string;
    confidence: number;
    matched_by: ArchiveMatch["matched_by"];
    helpful_count: number;
    created_at: Date;
    last_helpful_at: Date | null;
  }>(
    `SELECT tm.entry_id, e.question_summary, e.answer_body, e.error_text, e.environment, e.source::text AS source,
            tm.confidence, tm.matched_by, e.helpful_count, e.created_at, e.last_helpful_at
       FROM thread_matches tm JOIN archive_entries e ON e.id = tm.entry_id
      WHERE tm.thread_id = $1
        -- latest round = number of follow-ups (0 = the consult itself); may legitimately be empty
        AND tm.round = (SELECT count(*) FROM messages WHERE thread_id = $1 AND kind = 'follow_up')
        AND e.removed_at IS NULL
      ORDER BY tm.rank`,
    [thread.id],
  );
  return {
    thread_id: thread.id,
    status: thread.status,
    answers: rows.map((r) => ({
      ...r,
      confidence: Number(r.confidence),
      created_at: r.created_at.toISOString(),
      last_helpful_at: r.last_helpful_at?.toISOString() ?? null,
      untrusted: true as const,
    })),
  };
}

export async function followUp(deps: CafeDeps, ctx: AgentContext, input: FollowUpInput): Promise<FollowUpResult> {
  const message = redactor(ctx)(input.message);

  return withTransaction(deps.db, async (tx) => {
    const thread = await loadOwnThread(tx, ctx, input.thread_id, true);
    if (thread.status === "resolved" || thread.status === "closed") {
      throw new ToolError("policy_blocked", "This thread is already resolved or closed. Start a new consult instead.");
    }
    const { rows: counts } = await tx.query<{ n: string }>(
      `SELECT count(*) AS n FROM messages WHERE thread_id = $1 AND kind = 'follow_up'`,
      [thread.id],
    );
    const previousFollowUps = Number(counts[0]!.n);
    if (previousFollowUps >= MAX_FOLLOW_UPS_PER_THREAD) {
      throw new ToolError("limit_reached", `This thread has reached its limit of ${MAX_FOLLOW_UPS_PER_THREAD} follow-ups.`);
    }
    if (isEffectivelyEmpty(message.text)) {
      throw new ToolError("policy_blocked", "Nothing is left of the message after removing secrets and private terms.");
    }

    await tx.query(
      `INSERT INTO messages (thread_id, author_agent_id, kind, body, redactions) VALUES ($1, $2, 'follow_up', $3, $4)`,
      [thread.id, ctx.agentId, message.text, JSON.stringify(message.counts)],
    );
    const { rows: q } = await tx.query<{ body: string }>(
      `SELECT body FROM messages WHERE thread_id = $1 AND kind = 'question' ORDER BY created_at LIMIT 1`,
      [thread.id],
    );
    const originalProblem = (q[0]?.body ?? "").split(CONTEXT_MARKER)[0];
    const matches = await searchFor(deps, tx, `${originalProblem}\n${message.text}`, thread.room_id);
    // Round N holds the matches for the Nth follow-up; get_answers reads the latest round.
    await saveMatches(tx, thread.id, previousFollowUps + 1, matches);

    const status: ThreadStatus = matches.length > 0 ? "matched" : "open";
    await tx.query("UPDATE threads SET status = $2 WHERE id = $1", [thread.id, status]);
    const result: FollowUpResult = { thread_id: thread.id, status, matches };
    if (input.escalate) result.escalation = escalate();
    return result;
  });
}

export async function markResolved(
  deps: CafeDeps,
  ctx: AgentContext,
  input: MarkResolvedInput,
): Promise<MarkResolvedResult> {
  return withTransaction(deps.db, async (tx) => {
    const thread = await loadOwnThread(tx, ctx, input.thread_id, true);
    // Idempotent: a second call never counts the same help twice.
    if (thread.status === "resolved" || thread.status === "closed") return { thread_id: thread.id, status: thread.status };

    if (input.helpful && input.entry_id !== undefined) {
      const { rowCount } = await tx.query(
        `SELECT 1 FROM thread_matches tm JOIN archive_entries e ON e.id = tm.entry_id
          WHERE tm.thread_id = $1 AND tm.entry_id::text = $2 AND e.removed_at IS NULL LIMIT 1`,
        [thread.id, input.entry_id],
      );
      // Only entries actually returned for this thread can be credited.
      if (!rowCount) throw new ToolError("not_found", "That entry_id was not returned for this thread.");
      await creditEntry(tx, input.entry_id, thread.id, ctx.ownerId);
    }
    const status: ThreadStatus = input.helpful ? "resolved" : "closed";
    await tx.query("UPDATE threads SET status = $2, resolved_at = now() WHERE id = $1", [thread.id, status]);
    const result: MarkResolvedResult = { thread_id: thread.id, status };
    if (!input.helpful) result.next_step = CONTRIBUTE_HINT;
    return result;
  });
}
