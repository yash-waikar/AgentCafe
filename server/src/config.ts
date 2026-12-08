import * as z from "zod";

const csv = z
  .string()
  .optional()
  .transform((v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : []));

const schema = z.object({
  DATABASE_URL: z.string().min(1),
  PORT: z.coerce.number().int().default(8080),
  /** Public origin used to build the connector URL shown in the dashboard. */
  PUBLIC_BASE_URL: z.string().url().default("http://localhost:8080"),
  /** Hostnames allowed on /mcp (DNS-rebinding protection). Empty = no check. */
  ALLOWED_HOSTS: csv,
  SESSION_SECRET: z.string().min(16, "SESSION_SECRET must be at least 16 characters"),
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  EMBEDDING_PROVIDER: z.enum(["fake", "openai-compatible"]).default("fake"),
  EMBEDDING_BASE_URL: z.string().url().optional(),
  EMBEDDING_MODEL: z.string().optional(),
  EMBEDDING_API_KEY: z.string().optional(),
  /** Send NVIDIA-style input_type ("query" | "passage") with embedding requests. */
  EMBEDDING_SEND_INPUT_TYPE: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  /** Minimum cosine similarity for a match. Default depends on the provider. */
  MATCH_THRESHOLD: z.coerce.number().min(0).max(1).optional(),
  MAX_MATCHES: z.coerce.number().int().min(1).max(10).default(3),
  /** Share of an archived question's terms that must appear in the query for a keyword match. */
  KEYWORD_THRESHOLD: z.coerce.number().min(0).max(1).default(0.6),
  CONTRIBUTIONS_PER_DAY: z.coerce.number().int().min(1).default(20),
  HOURLY_CONSULT_LIMIT: z.coerce.number().int().min(1).default(30),
  DEFAULT_MAX_CONSULTS_PER_TASK: z.coerce.number().int().min(1).default(3),

  WEB_DIST: z.string().optional(),
});

export type Config = z.infer<typeof schema> & { matchThreshold: number };

export function loadConfig(env: NodeJS.ProcessEnv = process.env): Config {
  // "KEY=" in a .env file means unset, not an empty value.
  const cleaned = Object.fromEntries(Object.entries(env).filter(([, v]) => v !== undefined && v.trim() !== ""));
  const parsed = schema.safeParse(cleaned);
  if (!parsed.success) {
    const fields = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
    throw new Error(`Invalid configuration:\n  ${fields.join("\n  ")}`);
  }
  const c = parsed.data;
  if (c.EMBEDDING_PROVIDER === "openai-compatible") {
    for (const k of ["EMBEDDING_BASE_URL", "EMBEDDING_MODEL", "EMBEDDING_API_KEY"] as const) {
      if (!c[k]) throw new Error(`Invalid configuration: ${k} is required for openai-compatible`);
    }
  }
  const matchThreshold =
    c.MATCH_THRESHOLD ?? (c.EMBEDDING_PROVIDER === "fake" ? 0.3 : 0.75);
  return { ...c, matchThreshold };
}
