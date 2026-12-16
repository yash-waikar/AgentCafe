import * as z from "zod";

const csv = z
  .string()
  .optional()
  .transform((v) => (v ? v.split(",").map((s) => s.trim()).filter(Boolean) : []));

const bool = (def: "true" | "false") =>
  z.enum(["true", "false"]).default(def).transform((v) => v === "true");

const schema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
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

  /** Send dimensions=1024 so models with adjustable output size (e.g. nvidia/nemotron-3.5-embed-1b) fit vector(1024). */
  EMBEDDING_SEND_DIMENSIONS: z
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

  /** Reverse proxies in front of the app whose X-Forwarded-For is trusted (0 = none). Used for client IPs. */
  TRUST_PROXY: z.coerce.number().int().min(0).default(1),
  DB_POOL_MAX: z.coerce.number().int().min(1).default(10),
  /** Cancel any single SQL statement that runs longer than this. */
  DB_STATEMENT_TIMEOUT_MS: z.coerce.number().int().min(100).default(15_000),
  /** Run pending migrations when the server starts. Turn off when migrating as a separate deploy step. */
  RUN_MIGRATIONS: bool("true"),
  /** pgvector HNSW search width. The default (40) caps a vector search at 40 rows. */
  HNSW_EF_SEARCH: z.coerce.number().int().min(10).max(1000).default(100),
  /** Sign-up and sign-in attempts allowed per client IP per 15 minutes. */
  AUTH_ATTEMPTS_PER_15_MIN: z.coerce.number().int().min(1).default(20),
  /** Escape hatch for staging: permit the offline fake embedder when NODE_ENV=production. */
  ALLOW_FAKE_EMBEDDINGS: bool("false"),

  WEB_DIST: z.string().optional(),
  /** Set by Render. Used as the default public hostname when ALLOWED_HOSTS / PUBLIC_BASE_URL are not set. */
  RENDER_EXTERNAL_HOSTNAME: z.string().optional(),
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
  // On Render the service knows its own public hostname; explicit settings (e.g. a custom domain) win.
  if (c.RENDER_EXTERNAL_HOSTNAME) {
    if (c.ALLOWED_HOSTS.length === 0) c.ALLOWED_HOSTS = [c.RENDER_EXTERNAL_HOSTNAME];
    if (cleaned.PUBLIC_BASE_URL === undefined) c.PUBLIC_BASE_URL = `https://${c.RENDER_EXTERNAL_HOSTNAME}`;
  }
  if (c.EMBEDDING_PROVIDER === "openai-compatible") {
    for (const k of ["EMBEDDING_BASE_URL", "EMBEDDING_MODEL", "EMBEDDING_API_KEY"] as const) {
      if (!c[k]) throw new Error(`Invalid configuration: ${k} is required for openai-compatible`);
    }
  }
  if (c.NODE_ENV === "production") {
    const problems: string[] = [];
    if (c.EMBEDDING_PROVIDER === "fake" && !c.ALLOW_FAKE_EMBEDDINGS)
      problems.push("EMBEDDING_PROVIDER=fake is not allowed in production (set ALLOW_FAKE_EMBEDDINGS=true only for staging)");
    if (/dev-only|change-me/i.test(c.SESSION_SECRET)) problems.push("SESSION_SECRET is a placeholder");
    if (!c.COOKIE_SECURE) problems.push("COOKIE_SECURE must be true");
    if (c.ALLOWED_HOSTS.length === 0) problems.push("ALLOWED_HOSTS must list the public hostname(s)");
    if (!c.PUBLIC_BASE_URL.startsWith("https://")) problems.push("PUBLIC_BASE_URL must be https");
    if (problems.length) throw new Error("Unsafe production configuration:\n  " + problems.join("\n  "));
  }
  const matchThreshold =
    c.MATCH_THRESHOLD ?? (c.EMBEDDING_PROVIDER === "fake" ? 0.3 : 0.75);
  return { ...c, matchThreshold };
}
