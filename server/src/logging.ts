/**
 * Structured logger that only accepts known-safe fields.
 *
 * Agent-supplied text (problems, context, follow-ups) must never reach logs, so the logger
 * has no free-text "message" parameter for request data: callers pass an event name plus
 * fields from a fixed allowlist of identifiers, counts and codes. Anything else is dropped.
 */
const ALLOWED_FIELDS = new Set([
  "agent_id",
  "owner_id",
  "thread_id",
  "tool",
  "status",
  "code",
  "duration_ms",
  "matches",
  "redaction_count",
  "port",
  "migrations",
  "count",
  "provider",
  "model",
  "error_name",
  "pg_code",
  "http_status",
  "request_id",
  "method",
  "path",
]);

export type LogFields = Record<string, string | number | boolean | null | undefined | string[]>;
export type LogSink = (line: string) => void;

export interface Logger {
  info(event: string, fields?: LogFields): void;
  warn(event: string, fields?: LogFields): void;
  error(event: string, fields?: LogFields): void;
}

export function createLogger(sink: LogSink = (l) => process.stdout.write(l + "\n")): Logger {
  const write = (level: string, event: string, fields: LogFields = {}) => {
    const safe: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(fields)) if (ALLOWED_FIELDS.has(k)) safe[k] = v;
    sink(JSON.stringify({ ts: new Date().toISOString(), level, event, ...safe }));
  };
  return {
    info: (e, f) => write("info", e, f),
    warn: (e, f) => write("warn", e, f),
    error: (e, f) => write("error", e, f),
  };
}

/** Describe an error without its message (pg messages can echo values). */
export function errorFields(err: unknown): LogFields {
  const e = err as { name?: string; code?: string };
  return { error_name: e?.name ?? "unknown", pg_code: typeof e?.code === "string" ? e.code : undefined };
}
