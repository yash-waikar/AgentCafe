import { createLogger } from "../logging.js";
import { migrate } from "./migrate.js";
import { createPool } from "./pool.js";

const url = process.env.DATABASE_URL;
if (!url) throw new Error("DATABASE_URL is required");
const db = createPool(url);
const log = createLogger();
const ran = await migrate(db);
log.info("migrations_applied", { migrations: ran, count: ran.length });
await db.end();
