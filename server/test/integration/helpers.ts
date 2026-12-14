import { once } from "node:events";
import { readFile } from "node:fs/promises";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { createApp } from "../../src/app.js";
import { SeedFileSchema, seedArchive } from "../../src/archive/seed.js";
import { loadConfig } from "../../src/config.js";
import { migrate } from "../../src/db/migrate.js";
import type { Db } from "../../src/db/pool.js";
import { createPool } from "../../src/db/pool.js";
import { FakeEmbedder } from "../../src/embeddings/fake.js";
import { createLogger } from "../../src/logging.js";

const here = path.dirname(fileURLToPath(import.meta.url));
export const TEST_DB_URL = process.env.TEST_DATABASE_URL ?? "postgres://cafe:cafe@localhost:5432/cafe_test";

export interface TestApp {
  db: Db;
  base: string;
  logs: string[];
  close: () => Promise<void>;
}

/** Fresh schema, seeded archive, app listening on a random port. */
export async function startTestApp(env: Record<string, string> = {}): Promise<TestApp> {
  const db = createPool(TEST_DB_URL);
  await db.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
  await migrate(db);
  const config = loadConfig({
    DATABASE_URL: TEST_DB_URL,
    SESSION_SECRET: "integration-test-session-secret",
    PUBLIC_BASE_URL: "http://cafe.test",
    WEB_DIST: path.join(here, "no-web-dist"),
    AUTH_ATTEMPTS_PER_15_MIN: "100000", // tests sign up and in constantly from one IP
    ...env,
  });
  const embedder = new FakeEmbedder();
  const seed = SeedFileSchema.parse(JSON.parse(await readFile(path.resolve(here, "../../../seed/archive.json"), "utf8")));
  await seedArchive(db, embedder, seed);

  const logs: string[] = [];
  const app = createApp({ db, config, embedder, logger: createLogger((l) => logs.push(l)) });
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    db,
    base,
    logs,
    close: async () => {
      server.closeAllConnections();
      await new Promise<void>((r) => server.close(() => r()));
      await db.end();
    },
  };
}

/** Minimal cookie-carrying client for the dashboard API. */
export class Owner {
  private cookie = "";
  constructor(private readonly base: string) {}

  async req<T = any>(method: string, p: string, body?: unknown): Promise<{ status: number; body: T }> {
    const res = await fetch(`${this.base}/api${p}`, {
      method,
      headers: { "content-type": "application/json", ...(this.cookie ? { cookie: this.cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get("set-cookie");
    if (set) this.cookie = set.split(";")[0]!;
    return { status: res.status, body: (await res.json()) as T };
  }

  static async signUp(base: string, email = `owner-${Math.random().toString(36).slice(2)}@example.com`) {
    const o = new Owner(base);
    const r = await o.req("POST", "/signup", { email, password: "a-long-password" });
    if (r.status !== 201) throw new Error(`signup failed: ${r.status}`);
    return o;
  }

  async createAgent(name = "test-agent", room = "devops"): Promise<{ id: string; key: string; connector_url: string }> {
    const r = await this.req("POST", "/agents", { name, room });
    if (r.status !== 201) throw new Error(`create agent failed: ${r.status} ${JSON.stringify(r.body)}`);
    return r.body;
  }
}

export async function connectMcp(base: string, key: string): Promise<Client> {
  const client = new Client({ name: "agent-cafe-tests", version: "1.0.0" });
  const transport = new StreamableHTTPClientTransport(new URL(`${base}/mcp`), {
    requestInit: { headers: { Authorization: `Bearer ${key}` } },
  });
  await client.connect(transport);
  return client;
}

export async function call(client: Client, name: string, args: Record<string, unknown>) {
  const r = (await client.callTool({ name, arguments: args })) as CallToolResult;
  return { ...r, data: r.structuredContent as any, text: (r.content[0] as { text: string }).text };
}

/** Every row of every table, as text, for "never stored" assertions. */
export async function dumpDatabase(db: Db, exclude: string[] = []): Promise<string> {
  const { rows } = await db.query<{ tablename: string }>("SELECT tablename FROM pg_tables WHERE schemaname = 'public'");
  const parts: string[] = [];
  for (const { tablename } of rows) {
    if (exclude.includes(tablename)) continue;
    const r = await db.query(`SELECT row_to_json(t)::text AS j FROM "${tablename}" t`);
    parts.push(...r.rows.map((x: { j: string }) => x.j));
  }
  return parts.join("\n");
}
