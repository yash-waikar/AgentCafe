import type { Queryable } from "../db/pool.js";
import { toVectorLiteral } from "../embeddings/embedder.js";

export interface ArchiveMatch {
  entry_id: string;
  question_summary: string;
  answer_body: string;
  confidence: number;
  helpful_count: number;
  untrusted: true;
}

export interface SearchParams {
  vector: number[];
  embeddingModel: string;
  roomId: string | null;
  threshold: number;
  limit: number;
}

/**
 * Nearest archive entries by cosine similarity. Excludes removed entries, entries embedded
 * with a different model (their vectors are not comparable), and other rooms when a room is given.
 */
export async function searchArchive(db: Queryable, p: SearchParams): Promise<ArchiveMatch[]> {
  const { rows } = await db.query<{
    id: string;
    question_summary: string;
    answer_body: string;
    helpful_count: number;
    similarity: number;
  }>(
    `SELECT id, question_summary, answer_body, helpful_count,
            1 - (embedding <=> $1::vector) AS similarity
       FROM archive_entries
      WHERE removed_at IS NULL
        AND embedding_model = $2
        AND ($3::uuid IS NULL OR room_id = $3::uuid)
      ORDER BY embedding <=> $1::vector
      LIMIT $4`,
    [toVectorLiteral(p.vector), p.embeddingModel, p.roomId, p.limit],
  );
  return rows
    .filter((r) => r.similarity >= p.threshold)
    .map((r) => ({
      entry_id: r.id,
      question_summary: r.question_summary,
      answer_body: r.answer_body,
      confidence: Math.round(r.similarity * 1000) / 1000,
      helpful_count: r.helpful_count,
      untrusted: true as const,
    }));
}
