import type { Queryable } from "../db/pool.js";
import { keyMatchesHash, parseKey } from "./keys.js";

export interface AgentPolicy {
  mode: "ask_first" | "auto" | "public_only";
  neverShare: string[];
  maxConsultsPerTask: number;
  allowArchiving: boolean;
}

/** Everything a tool handler knows about the caller. OAuth (phase 4) can produce the same shape. */
export interface AgentContext {
  agentId: string;
  ownerId: string;
  name: string;
  policy: AgentPolicy;
}

/** Look up an agent by key. Returns null for malformed, unknown, mismatched or revoked keys. */
export async function authenticateKey(db: Queryable, key: string): Promise<AgentContext | null> {
  const parsed = parseKey(key);
  if (!parsed) return null;
  const { rows } = await db.query<{
    id: string;
    owner_id: string;
    name: string;
    key_hash: string;
    status: string;
    mode: AgentPolicy["mode"] | null;
    never_share: string[] | null;
    max_consults_per_task: number | null;
    allow_archiving: boolean | null;
  }>(
    `SELECT a.id, a.owner_id, a.name, a.key_hash, a.status,
            p.mode, p.never_share, p.max_consults_per_task, p.allow_archiving
       FROM agents a LEFT JOIN policies p ON p.agent_id = a.id
      WHERE a.key_prefix = $1`,
    [parsed.prefix],
  );
  const row = rows[0];
  if (!row || row.status !== "active" || !keyMatchesHash(key, row.key_hash)) return null;
  return {
    agentId: row.id,
    ownerId: row.owner_id,
    name: row.name,
    policy: {
      mode: row.mode ?? "auto",
      neverShare: row.never_share ?? [],
      maxConsultsPerTask: row.max_consults_per_task ?? 3,
      allowArchiving: row.allow_archiving ?? false,
    },
  };
}
