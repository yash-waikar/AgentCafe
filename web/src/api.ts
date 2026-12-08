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
  agents: () => req<{ connector_url: string; agents: Agent[] }>("GET", "/agents"),
  createAgent: (name: string, room: string) => req<Connection & { name: string }>("POST", "/agents", { name, room }),
  rotate: (id: string) => req<Connection>("POST", `/agents/${id}/rotate`),
  revoke: (id: string) => req<{ id: string; status: string }>("POST", `/agents/${id}/revoke`),
  updatePolicy: (id: string, never_share: string[], max_consults_per_task: number) =>
    req("PUT", `/agents/${id}/policy`, { never_share, max_consults_per_task }),
  activity: (id: string) => req<{ consults: Consult[]; tool_calls: ToolCall[] }>("GET", `/agents/${id}/activity`),
};
