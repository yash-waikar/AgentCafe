import { createApp } from "./app.js";
import { loadConfig } from "./config.js";
import { migrate } from "./db/migrate.js";
import { createPool } from "./db/pool.js";
import { createEmbedder } from "./embeddings/embedder.js";
import { createLogger, errorFields } from "./logging.js";

const logger = createLogger();
const config = loadConfig();
const db = createPool(config.DATABASE_URL);
db.on("error", (err) => logger.error("pg_pool_error", errorFields(err)));

const ran = await migrate(db);
if (ran.length) logger.info("migrations_applied", { migrations: ran });

const embedder = createEmbedder(config);
const app = createApp({ db, config, embedder, logger });
const server = app.listen(config.PORT, () =>
  logger.info("listening", { port: config.PORT, provider: config.EMBEDDING_PROVIDER, model: embedder.model }),
);

const shutdown = () => {
  server.close(() => void db.end().then(() => process.exit(0)));
};
process.on("SIGTERM", shutdown);
process.on("SIGINT", shutdown);
