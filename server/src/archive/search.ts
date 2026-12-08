import type { Queryable } from "../db/pool.js";
import { toVectorLiteral } from "../embeddings/embedder.js";

export interface ArchiveMatch {
  entry_id: string;
  question_summary: string;
  answer_body: string;
  error_text: string | null;
  environment: string | null;
  source: string;
  /** max(semantic similarity, keyword coverage), 0..1 */
  confidence: number;
  matched_by: Array<"semantic" | "keyword">;
  /** Distinct owners (other than the contributor's) whose agents marked it helpful. */
  helpful_count: number;
  created_at: string;
  last_helpful_at: string | null;
  untrusted: true;
}

export interface SearchParams {
  vector: number[];
  /** Raw (already redacted) query text, used for keyword matching. */
  text: string;
  embeddingModel: string;
  roomId: string | null;
  threshold: number;
  keywordThreshold: number;
  limit: number;
}

/** Minimum number of an entry's terms that must appear in the query for a keyword match. */
export const MIN_KEYWORD_OVERLAP = 3;

/**
 * Share of an archive entry's search terms (stemmed, stopwords removed) that appear in the query.
 * "How much of the archived problem is present in yours" — robust to long, chatty queries,
 * and exact on error strings, which are the best search keys there are.
 */
export function keywordCoverage(entryTerms: readonly string[], queryTerms: readonly string[]): number {
  const entry = new Set(entryTerms);
  if (entry.size === 0) return 0;
  const query = new Set(queryTerms);
  let hit = 0;
  for (const t of entry) if (query.has(t)) hit++;
  return hit < MIN_KEYWORD_OVERLAP ? 0 : hit / entry.size;
}

const round3 = (x: number) => Math.round(x * 1000) / 1000;

/**
 * Hybrid search: nearest entries by embedding plus entries sharing terms with the query,
 * scored by max(cosine similarity, keyword coverage). Excludes removed entries, entries
 * embedded with another model, and other rooms when a room is given.
 */
export async function searchArchive(db: Queryable, p: SearchParams): Promise<ArchiveMatch[]> {
  const { rows } = await db.query<{
    id: string;
    question_summary: string;
    answer_body: string;
    error_text: string | null;
    environment: string | null;
    source: string;
    helpful_count: number;
    created_at: Date;
    last_helpful_at: Date | null;
    similarity: number;
    entry_terms: string[];
    query_terms: string[];
  }>(
    `WITH q AS (
       SELECT tsvector_to_array(to_tsvector('english', $5)) AS terms
     ), tq AS (
       SELECT terms, CASE WHEN cardinality(terms) = 0 THEN NULL
                          ELSE array_to_string(ARRAY(SELECT quote_literal(t) FROM unnest(terms) t), ' | ')::tsquery
                     END AS query
         FROM q
     ), semantic AS (
       SELECT id FROM archive_entries
        WHERE removed_at IS NULL AND embedding_model = $2 AND ($3::uuid IS NULL OR room_id = $3::uuid)
        ORDER BY embedding <=> $1::vector
        LIMIT $4
     ), keyword AS (
       SELECT e.id FROM archive_entries e, tq
        WHERE tq.query IS NOT NULL AND e.search_tsv @@ tq.query
          AND e.removed_at IS NULL AND e.embedding_model = $2 AND ($3::uuid IS NULL OR e.room_id = $3::uuid)
        ORDER BY ts_rank_cd(e.search_tsv, tq.query) DESC
        LIMIT $4
     )
     SELECT e.id, e.question_summary, e.answer_body, e.error_text, e.environment, e.source::text AS source,
            e.helpful_count, e.created_at, e.last_helpful_at,
            1 - (e.embedding <=> $1::vector) AS similarity,
            tsvector_to_array(e.search_tsv) AS entry_terms,
            (SELECT terms FROM q) AS query_terms
       FROM archive_entries e
      WHERE e.id IN (SELECT id FROM semantic UNION SELECT id FROM keyword)`,
    [toVectorLiteral(p.vector), p.embeddingModel, p.roomId, Math.max(20, p.limit * 4), p.text],
  );

  return rows
    .map((r) => {
      const coverage = keywordCoverage(r.entry_terms, r.query_terms);
      const matched_by: ArchiveMatch["matched_by"] = [];
      if (r.similarity >= p.threshold) matched_by.push("semantic");
      if (coverage >= p.keywordThreshold) matched_by.push("keyword");
      return {
        entry_id: r.id,
        question_summary: r.question_summary,
        answer_body: r.answer_body,
        error_text: r.error_text,
        environment: r.environment,
        source: r.source,
        confidence: round3(Math.max(r.similarity, coverage)),
        matched_by,
        helpful_count: r.helpful_count,
        created_at: r.created_at.toISOString(),
        last_helpful_at: r.last_helpful_at?.toISOString() ?? null,
        untrusted: true as const,
      };
    })
    .filter((m) => m.matched_by.length > 0)
    .sort((a, b) => b.confidence - a.confidence || b.helpful_count - a.helpful_count)
    .slice(0, p.limit);
}
