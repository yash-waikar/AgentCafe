import { existsSync } from "node:fs";
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Db } from "./pool.js";
import { withTransaction } from "./pool.js";

const here = path.dirname(fileURLToPath(import.meta.url));

/** server/migrations, reached from src/db (tsx) or dist/src/db (compiled). */
export function defaultMigrationsDir(): string {
  const candidates = [path.resolve(here, "../../migrations"), path.resolve(here, "../../../migrations")];
  const found = candidates.find((p) => existsSync(p));
  if (!found) throw new Error("migrations directory not found");
  return found;
}

/** Apply every *.sql file in filename order, each once, each in its own transaction. */
export async function migrate(db: Db, dir = defaultMigrationsDir()): Promise<string[]> {
  // One migrator at a time: several instances may boot together. The lock is held on its own
  // connection for the whole run and released even on failure.
  const lock = await db.connect();
  try {
    await lock.query("SELECT pg_advisory_lock(727274)");
    return await applyPending(db, dir);
  } finally {
    await lock.query("SELECT pg_advisory_unlock(727274)").catch(() => undefined);
    lock.release();
  }
}

async function applyPending(db: Db, dir: string): Promise<string[]> {
  await db.query(
    "CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())",
  );
  const files = (await readdir(dir)).filter((f) => f.endsWith(".sql")).sort();
  const applied = new Set(
    (await db.query<{ name: string }>("SELECT name FROM schema_migrations")).rows.map((r) => r.name),
  );
  const ran: string[] = [];
  for (const file of files) {
    if (applied.has(file)) continue;
    const sql = await readFile(path.join(dir, file), "utf8");
    await withTransaction(db, async (c) => {
      await c.query(sql);
      await c.query("INSERT INTO schema_migrations (name) VALUES ($1)", [file]);
    });
    ran.push(file);
  }
  return ran;
}
