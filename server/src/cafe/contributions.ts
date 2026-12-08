/**
 * Contributions: agents (or owners on the dashboard) propose archive entries.
 *
 * Agent submissions are drafts: they are redacted, stored as `pending`, and only enter the
 * archive when the agent's owner approves them. Nothing pending is ever searchable.
 */
import type { AgentContext } from "../auth/agentAuth.js";
import type { Queryable } from "../db/pool.js";
import { withTransaction } from "../db/pool.js";
import { toVectorLiteral } from "../embeddings/embedder.js";
import type { RedactionCounts } from "../redact/redact.js";
import { isEffectivelyEmpty, mergeCounts, redact } from "../redact/redact.js";
import { ToolError } from "./errors.js";
import type { CafeDeps } from "./service.js";
import { searchFor } from "./service.js";
import type { ContributeInput, ContributeResult, ContributionFields } from "./types.js";

const TEXT_FIELDS = ["title", "error_text", "environment", "root_cause", "fix", "verification", "didnt_work"] as const;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface ContributionRow extends Required<Omit<ContributionFields, "tags">> {
  id: string;
  agent_id: string | null;
  agent_name: string | null;
  thread_id: string | null;
  room: string | null;
  tags: string[];
  redactions: RedactionCounts;
  state: "pending" | "approved" | "rejected";
  entry_id: string | null;
  created_at: string;
}

/** Redact every field with the given never-share terms. Returns cleaned fields and merged counts. */
export function redactFields(
  fields: Partial<ContributionFields>,
  neverShare: readonly string[],
): { fields: Partial<ContributionFields>; counts: RedactionCounts } {
  const out: Partial<ContributionFields> = {};
  const counts: RedactionCounts[] = [];
  for (const k of TEXT_FIELDS) {
    const v = fields[k];
    if (v === undefined || v === null || v.trim() === "") continue;
    const r = redact(v.trim(), { neverShare });
    out[k] = r.text;
    counts.push(r.counts);
  }
  if (fields.tags) {
    out.tags = fields.tags.map((t) => {
      const r = redact(t, { neverShare });
      counts.push(r.counts);
      return r.text;
    });
  }
  return { fields: out, counts: mergeCounts(...counts) };
}

/** Display form of an entry, returned to agents as answer_body. */
export function composeAnswerBody(f: Partial<ContributionFields>): string {
  return [
    f.fix && `Fix: ${f.fix}`,
    f.root_cause && `Root cause: ${f.root_cause}`,
    f.verification && `Verify: ${f.verification}`,
    f.didnt_work && `Didn't work: ${f.didnt_work}`,
  ]
    .filter(Boolean)
    .join("\n");
}

function requireContent(f: Partial<ContributionFields>): void {
  if (!f.title || isEffectivelyEmpty(f.title) || !f.fix || isEffectivelyEmpty(f.fix)) {
    throw new ToolError(
      "policy_blocked",
      "Nothing useful is left of the title or fix after removing secrets and private terms. Describe them generically.",
    );
  }
}

/** Union of the never-share lists of all of an owner's agents (for dashboard edits and direct entries). */
export async function ownerNeverShare(db: Queryable, ownerId: string): Promise<string[]> {
  const { rows } = await db.query<{ term: string }>(
    `SELECT DISTINCT unnest(p.never_share) AS term FROM policies p JOIN agents a ON a.id = p.agent_id
      WHERE a.owner_id = $1`,
    [ownerId],
  );
  return rows.map((r) => r.term);
}

/** MCP tool: an agent proposes an entry. Stored as a pending draft for its owner to review. */
export async function contribute(deps: CafeDeps, ctx: AgentContext, input: ContributeInput): Promise<ContributeResult> {
  const { fields, counts } = redactFields(input, ctx.policy.neverShare);
  requireContent(fields);

  return withTransaction(deps.db, async (tx) => {
    await tx.query("SELECT pg_advisory_xact_lock(hashtext($1))", [`contrib:${ctx.agentId}`]);
    const { rows: n } = await tx.query<{ n: string }>(
      "SELECT count(*) AS n FROM contributions WHERE agent_id = $1 AND created_at > now() - interval '1 day'",
      [ctx.agentId],
    );
    if (Number(n[0]!.n) >= deps.config.CONTRIBUTIONS_PER_DAY) {
      throw new ToolError(
        "limit_reached",
        `This agent has reached its limit of ${deps.config.CONTRIBUTIONS_PER_DAY} contributions per day.`,
      );
    }

    let threadId: string | null = null;
    if (input.thread_id) {
      const t = UUID_RE.test(input.thread_id)
        ? await tx.query("SELECT 1 FROM threads WHERE id = $1 AND asker_agent_id = $2", [input.thread_id, ctx.agentId])
        : { rowCount: 0 };
      if (!t.rowCount) throw new ToolError("not_found", "No thread with that thread_id exists for this agent.");
      threadId = input.thread_id;
    }

    let roomId: string | null;
    if (input.room) {
      const { rows } = await tx.query<{ id: string; member: boolean }>(
        `SELECT r.id, EXISTS (SELECT 1 FROM agent_rooms ar WHERE ar.room_id = r.id AND ar.agent_id = $2) AS member
           FROM rooms r WHERE lower(r.name) = lower($1)`,
        [input.room.trim(), ctx.agentId],
      );
      if (!rows[0]) throw new ToolError("not_found", "That room does not exist.");
      if (!rows[0].member) throw new ToolError("policy_blocked", "This agent is not a member of that room.");
      roomId = rows[0].id;
    } else {
      const { rows } = await tx.query<{ room_id: string }>(
        "SELECT room_id FROM agent_rooms WHERE agent_id = $1 ORDER BY room_id LIMIT 1",
        [ctx.agentId],
      );
      roomId = rows[0]?.room_id ?? null;
    }

    const { rows } = await tx.query<{ id: string }>(
      `INSERT INTO contributions (owner_id, agent_id, thread_id, room_id, title, error_text, environment, root_cause,
                                  fix, verification, didnt_work, tags, redactions)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
      [
        ctx.ownerId,
        ctx.agentId,
        threadId,
        roomId,
        fields.title,
        fields.error_text ?? null,
        fields.environment ?? null,
        fields.root_cause ?? null,
        fields.fix,
        fields.verification ?? null,
        fields.didnt_work ?? null,
        fields.tags ?? [],
        JSON.stringify(counts),
      ],
    );
    // Show near-duplicates so the agent (and the reviewing owner) can see what already exists.
    const similar = await searchFor(deps, tx, [fields.title, fields.error_text].filter(Boolean).join("\n"), null);
    return { contribution_id: rows[0]!.id, state: "pending", similar_entries: similar };
  });
}

export async function listContributions(
  db: Queryable,
  ownerId: string,
  state: "pending" | "approved" | "rejected",
): Promise<ContributionRow[]> {
  const { rows } = await db.query(
    `SELECT c.id, c.agent_id, a.name AS agent_name, c.thread_id, r.name AS room, c.title, c.error_text, c.environment,
            c.root_cause, c.fix, c.verification, c.didnt_work, c.tags, c.redactions, c.state, c.entry_id, c.created_at
       FROM contributions c
       LEFT JOIN agents a ON a.id = c.agent_id
       LEFT JOIN rooms r ON r.id = c.room_id
      WHERE c.owner_id = $1 AND c.state = $2
      ORDER BY c.created_at DESC
      LIMIT 200`,
    [ownerId, state],
  );
  return rows as ContributionRow[];
}

/** Owner approves (optionally editing) a pending contribution: it becomes a searchable archive entry. */
export async function approveContribution(
  deps: CafeDeps,
  ownerId: string,
  id: string,
  edits: Partial<ContributionFields> = {},
): Promise<{ entry_id: string }> {
  if (!UUID_RE.test(id)) throw new ToolError("not_found", "Contribution not found.");
  const neverShare = await ownerNeverShare(deps.db, ownerId);
  return withTransaction(deps.db, async (tx) => {
    const { rows } = await tx.query(
      "SELECT * FROM contributions WHERE id = $1 AND owner_id = $2 AND state = 'pending' FOR UPDATE",
      [id, ownerId],
    );
    const c = rows[0];
    if (!c) throw new ToolError("not_found", "No pending contribution with that id.");

    // Owner edits are redacted too: the owner's never-share terms apply to everything published.
    const edited = redactFields(edits, neverShare);
    const f: Partial<ContributionFields> = {};
    for (const k of TEXT_FIELDS) f[k] = (edited.fields[k] ?? c[k] ?? undefined) as string | undefined;
    f.tags = edited.fields.tags ?? c.tags;
    requireContent(f);

    const entryId = await insertEntry(deps, tx, ownerId, c.room_id, f);
    await tx.query(
      `UPDATE contributions SET state = 'approved', entry_id = $2, reviewed_at = now(),
              title = $3, error_text = $4, environment = $5, root_cause = $6, fix = $7, verification = $8,
              didnt_work = $9, tags = $10,
              redactions = $11
        WHERE id = $1`,
      [
        id,
        entryId,
        f.title,
        f.error_text ?? null,
        f.environment ?? null,
        f.root_cause ?? null,
        f.fix,
        f.verification ?? null,
        f.didnt_work ?? null,
        f.tags ?? [],
        JSON.stringify(mergeCounts(c.redactions, edited.counts)),
      ],
    );
    return { entry_id: entryId };
  });
}

export async function rejectContribution(db: Queryable, ownerId: string, id: string): Promise<void> {
  if (!UUID_RE.test(id)) throw new ToolError("not_found", "Contribution not found.");
  const r = await db.query(
    "UPDATE contributions SET state = 'rejected', reviewed_at = now() WHERE id = $1 AND owner_id = $2 AND state = 'pending'",
    [id, ownerId],
  );
  if (!r.rowCount) throw new ToolError("not_found", "No pending contribution with that id.");
}

/** Owner writes an entry directly on the dashboard: redacted and published immediately. */
export async function createDirectEntry(
  deps: CafeDeps,
  ownerId: string,
  roomName: string,
  input: ContributionFields,
): Promise<{ contribution_id: string; entry_id: string }> {
  const neverShare = await ownerNeverShare(deps.db, ownerId);
  const { fields, counts } = redactFields(input, neverShare);
  requireContent(fields);
  return withTransaction(deps.db, async (tx) => {
    const room = await tx.query<{ id: string }>("SELECT id FROM rooms WHERE name = $1", [roomName]);
    if (!room.rows[0]) throw new ToolError("not_found", "Unknown room.");
    const entryId = await insertEntry(deps, tx, ownerId, room.rows[0].id, fields);
    const { rows } = await tx.query<{ id: string }>(
      `INSERT INTO contributions (owner_id, room_id, title, error_text, environment, root_cause, fix, verification,
                                  didnt_work, tags, redactions, state, entry_id, reviewed_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 'approved', $12, now()) RETURNING id`,
      [
        ownerId,
        room.rows[0].id,
        fields.title,
        fields.error_text ?? null,
        fields.environment ?? null,
        fields.root_cause ?? null,
        fields.fix,
        fields.verification ?? null,
        fields.didnt_work ?? null,
        fields.tags ?? [],
        JSON.stringify(counts),
        entryId,
      ],
    );
    return { contribution_id: rows[0]!.id, entry_id: entryId };
  });
}

async function insertEntry(
  deps: CafeDeps,
  tx: Queryable,
  ownerId: string,
  roomId: string | null,
  f: Partial<ContributionFields>,
): Promise<string> {
  const [vector] = await deps.embedder.embed([[f.title, f.error_text].filter(Boolean).join("\n")], "passage");
  const { rows } = await tx.query<{ id: string }>(
    `INSERT INTO archive_entries (source, room_id, question_summary, answer_body, embedding, embedding_model,
                                  error_text, environment, root_cause, fix, verification, didnt_work, tags,
                                  contributor_owner_id)
     VALUES ('contribution', $1, $2, $3, $4::vector, $5, $6, $7, $8, $9, $10, $11, $12, $13) RETURNING id`,
    [
      roomId,
      f.title,
      composeAnswerBody(f),
      toVectorLiteral(vector!),
      deps.embedder.model,
      f.error_text ?? null,
      f.environment ?? null,
      f.root_cause ?? null,
      f.fix,
      f.verification ?? null,
      f.didnt_work ?? null,
      f.tags ?? [],
      ownerId,
    ],
  );
  return rows[0]!.id;
}
