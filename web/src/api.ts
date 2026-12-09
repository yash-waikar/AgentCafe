export interface Owner {
  id: string;
  email: string;
}
export interface Room {
  id: string;
  name: string;
  industry: string | null;
}
export interface Agent {
  id: string;
  name: string;
  key_prefix: string;
  status: "active" | "revoked";
  created_at: string;
  never_share: string[];
  max_consults_per_task: number;
  rooms: string[];
}
export interface Connection {
  id: string;
  connector_url: string;
  key: string;
  mcp_config: unknown;
  claude_code_command: string;
}
export interface Consult {
  thread_id: string;
  created_at: string;
  status: string;
  task_id: string | null;
  question: string;
  redactions: Record<string, number>;
  matched: boolean;
  helpful: boolean | null;
  follow_ups: number;
}
export interface ToolCall {
  tool: string;
  thread_id: string | null;
  status: string;
  duration_ms: number;
  created_at: string;
}

export interface EntryFields {
  title: string;
  error_text?: string;
  environment?: string;
  root_cause?: string;
  fix: string;
  verification?: string;
  didnt_work?: string;
  tags?: string[];
}
export interface ArchiveEntry {
  entry_id: string;
  question_summary: string;
  answer_body: string;
  error_text: string | null;
  environment: string | null;
  source: string;
  helpful_count: number;
  created_at: string;
  last_helpful_at: string | null;
  room?: string | null;
  confidence?: number;
  matched_by?: string[];
  mine?: boolean;
}
export interface Contribution {
  id: string;
  agent_name: string | null;
  thread_id: string | null;
  room: string | null;
  title: string;
  error_text: string | null;
  environment: string | null;
  root_cause: string | null;
  fix: string;
  verification: string | null;
  didnt_work: string | null;
  tags: string[];
  redactions: Record<string, number>;
  state: string;
  created_at: string;
  similar_entries?: ArchiveEntry[];
}

export type CafeOrigin = "seed" | "mine" | "community";
export interface CafeEntry {
  entry_id: string;
  question_summary: string;
  answer_body: string;
  error_text: string | null;
  environment: string | null;
  root_cause: string | null;
  fix: string | null;
  verification: string | null;
  didnt_work: string | null;
  tags: string[];
  helpful_count: number;
  created_at: string;
  last_helpful_at: string | null;
  room: string | null;
  industry: string;
  origin: CafeOrigin;
  mine: boolean;
  confidence?: number;
  matched_by?: string[];
}
export interface CafeParams {
  q?: string;
  industry?: string;
  room?: string;
  tag?: string;
  source?: "all" | "community" | "mine" | "seed";
  sort?: "relevance" | "newest" | "helpful" | "recently_helpful";
  limit?: number;
  offset?: number;
}
export interface CafeFacets {
  totals: { entries: number; community: number; mine: number; seed: number; this_week: number };
  industries: Array<{ industry: string; count: number }>;
  rooms: Array<{ name: string; industry: string; count: number }>;
  tags: Array<{ tag: string; count: number }>;
}

function query(params: object): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== "" && v !== null) qs.set(k, String(v));
  const s = qs.toString();
  return s ? `?${s}` : "";
}

export class ApiError extends Error {
  constructor(
    message: string,
    readonly status: number,
  ) {
    super(message);
  }
}

async function req<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: "same-origin",
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const json = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) throw new ApiError(json.error ?? `Request failed (${res.status})`, res.status);
  return json as T;
}

export const api = {
  me: () => req<Owner>("GET", "/me"),
  signup: (email: string, password: string) => req<Owner>("POST", "/signup", { email, password }),
  login: (email: string, password: string) => req<Owner>("POST", "/login", { email, password }),
  logout: () => req<{ ok: true }>("POST", "/logout"),
  rooms: () => req<Room[]>("GET", "/rooms"),
  publicStats: () =>
    req<{ entries: number; rooms: number; consults: number; hit_rate: number | null }>("GET", "/public/stats"),
  agents: () => req<{ connector_url: string; agents: Agent[] }>("GET", "/agents"),
  createAgent: (name: string, room: string) => req<Connection & { name: string }>("POST", "/agents", { name, room }),
  rotate: (id: string) => req<Connection>("POST", `/agents/${id}/rotate`),
  revoke: (id: string) => req<{ id: string; status: string }>("POST", `/agents/${id}/revoke`),
  updatePolicy: (id: string, never_share: string[], max_consults_per_task: number) =>
    req("PUT", `/agents/${id}/policy`, { never_share, max_consults_per_task }),
  activity: (id: string) => req<{ consults: Consult[]; tool_calls: ToolCall[] }>("GET", `/agents/${id}/activity`),
  contributions: (state: "pending" | "approved" | "rejected") =>
    req<Contribution[]>("GET", `/contributions?state=${state}`),
  approve: (id: string, edits: Partial<EntryFields>) =>
    req<{ entry_id: string }>("POST", `/contributions/${id}/approve`, { edits }),
  reject: (id: string) => req("POST", `/contributions/${id}/reject`),
  createEntry: (room: string, fields: EntryFields) => req<{ entry_id: string }>("POST", "/entries", { room, ...fields }),
  removeEntry: (id: string) => req("POST", `/entries/${id}/remove`),
  cafe: (p: CafeParams) => req<{ total: number; entries: CafeEntry[] }>("GET", `/cafe${query(p)}`),
  cafeFacets: () => req<CafeFacets>("GET", "/cafe/facets"),
  archive: (q: string) => req<ArchiveEntry[]>("GET", `/archive${q ? `?q=${encodeURIComponent(q)}` : ""}`),
};
