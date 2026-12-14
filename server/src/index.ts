import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { migrate } from "./db/migrate.js";
import { createPool } from "./db/pool.js";
import { createEmbedder } from "./embeddings/embedder.js";
import { createLogger, errorFields } from "./logging.js";

const logger = createLogger();
const config = loadConfig();
const db = createPool(config.DATABASE_URL, {
  max: config.DB_POOL_MAX,
  statementTimeoutMs: config.DB_STATEMENT_TIMEOUT_MS,
  hnswEfSearch: config.HNSW_EF_SEARCH,
});
db.on("error", (err) => logger.error("pg_pool_error", errorFields(err)));

if (config.RUN_MIGRATIONS) {
  const ran = await migrate(db);
  if (ran.length) logger.info("migrations_applied", { migrations: ran });
}

const embedder = createEmbedder(config);
const app = createApp({ db, config, embedder, logger });
const server = app.listen(config.PORT, () =>
  logger.info("listening", { port: config.PORT, provider: config.EMBEDDING_PROVIDER, model: embedder.model }),
);
// Stay above typical load-balancer idle timeouts (60s) so the balancer never reuses a connection we just closed.
server.keepAliveTimeout = 65_000;
server.headersTimeout = 66_000;

let stopping = false;
const shutdown = () => {
  if (stopping) return;
  stopping = true;
  logger.info("shutting_down");
  // Stop taking new connections, let in-flight requests finish, then close the pool.
  server.close(() => void db.end().then(() => process.exit(0)));
  server.closeIdleConnections();
  setTimeout(() => process.exit(1), 10_000).unref();
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
process.on("unhandledRejection", (err) => logger.error("unhandled_rejection", errorFields(err)));
process.on("uncaughtException", (err) => {
  logger.error("uncaught_exception", errorFields(err));
  shutdown();
});
