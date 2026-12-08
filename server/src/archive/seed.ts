import * as z from "zod";
import type { Db } from "../db/pool.js";
import type { Embedder } from "../embeddings/embedder.js";
import { toVectorLiteral } from "../embeddings/embedder.js";

export const SeedFileSchema = z.object({
  rooms: z.array(z.object({ name: z.string().min(1), industry: z.string().optional() })),
  entries: z.array(
    z.object({
      room: z.string().min(1),
      question_summary: z.string().min(10),
      answer_body: z.string().min(10),
    }),
  ),
});
export type SeedFile = z.infer<typeof SeedFileSchema>;

/** Upsert rooms and insert entries that are not already present (same room + question). */
export async function seedArchive(db: Db, embedder: Embedder, data: SeedFile): Promise<{ inserted: number; skipped: number }> {
  for (const r of data.rooms) {
    await db.query(
      `INSERT INTO rooms (name, industry) VALUES ($1, $2)
       ON CONFLICT (name) DO UPDATE SET industry = EXCLUDED.industry`,
      [r.name, r.industry ?? null],
    );
  }
  const roomIds = new Map(
    (await db.query<{ id: string; name: string }>("SELECT id, name FROM rooms")).rows.map((r) => [r.name, r.id]),
  );

  const pending: SeedFile["entries"] = [];
  let skipped = 0;
  for (const e of data.entries) {
    const roomId = roomIds.get(e.room);
    if (!roomId) throw new Error(`seed entry references unknown room "${e.room}"`);
    const exists = await db.query(
      "SELECT 1 FROM archive_entries WHERE room_id = $1 AND question_summary = $2 AND removed_at IS NULL",
      [roomId, e.question_summary],
    );
    if (exists.rowCount) skipped++;
    else pending.push(e);
  }

  const BATCH = 16;
  for (let i = 0; i < pending.length; i += BATCH) {
    const batch = pending.slice(i, i + BATCH);
    const vectors = await embedder.embed(
      batch.map((e) => e.question_summary),
      "passage",
    );
    for (const [j, e] of batch.entries()) {
      await db.query(
        `INSERT INTO archive_entries (source, room_id, question_summary, answer_body, embedding, embedding_model)
         VALUES ('seed', $1, $2, $3, $4::vector, $5)`,
        [roomIds.get(e.room), e.question_summary, e.answer_body, toVectorLiteral(vectors[j]!), embedder.model],
      );
    }
  }
  return { inserted: pending.length, skipped };
}
