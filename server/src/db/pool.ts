import pg from "pg";

export type Db = pg.Pool;
export type Queryable = pg.Pool | pg.PoolClient;

export interface PoolOptions {
  max?: number;
  statementTimeoutMs?: number;
  hnswEfSearch?: number;
}

export function createPool(connectionString: string, o: PoolOptions = {}): Db {
  // Per-connection pgvector settings, sent as connection startup options: a wider HNSW search (the
  // default caps a search at 40 rows) and iterative scans, so filtered searches (room, removed
  // entries) still return enough rows. Note: a transaction-mode pooler such as PgBouncer rejects
  // startup options; if one is put in front of the database, set these on the database instead
  // (ALTER DATABASE ... SET hnsw.ef_search = 100).
  const ef = Math.trunc(o.hnswEfSearch ?? 100);
  return new pg.Pool({
    connectionString,
    max: o.max ?? 10,
    statement_timeout: (o.statementTimeoutMs ?? 15_000) || false, // 0 = no limit (migrations)
    idle_in_transaction_session_timeout: 30_000,
    connectionTimeoutMillis: 5_000,
    idleTimeoutMillis: 30_000,
    options: `-c hnsw.ef_search=${ef} -c hnsw.iterative_scan=strict_order`,
  });
}

/** Run fn inside a transaction on a dedicated client. */
export async function withTransaction<T>(db: Db, fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK").catch(() => undefined);
    throw err;
  } finally {
    client.release();
  }
}
