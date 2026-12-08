/** Usage: pnpm seed [path/to/archive.json]   (default: ../seed/archive.json) */
import { existsSync } from "node:fs";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { SeedFileSchema, seedArchive } from "../src/archive/seed.js";
import { loadConfig } from "../src/config.js";
import { createPool } from "../src/db/pool.js";
import { createEmbedder } from "../src/embeddings/embedder.js";
import { createLogger } from "../src/logging.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const candidates = [path.resolve(here, "../../seed/archive.json"), path.resolve(here, "../../../seed/archive.json")];
const file = process.argv[2] ?? candidates.find((p) => existsSync(p));
if (!file) throw new Error("seed/archive.json not found; pass a path");

const config = loadConfig();
const db = createPool(config.DATABASE_URL);
const embedder = createEmbedder(config);
const log = createLogger();
const data = SeedFileSchema.parse(JSON.parse(await readFile(file, "utf8")));
const result = await seedArchive(db, embedder, data);
log.info("seed_complete", { count: result.inserted, model: embedder.model, status: `skipped ${result.skipped}` });
await db.end();
