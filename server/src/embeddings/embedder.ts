import type { Config } from "../config.js";
import { FakeEmbedder } from "./fake.js";
import { OpenAICompatibleEmbedder } from "./openaiCompatible.js";

/** Must match the vector(N) column in migrations/001_init.sql. */
export const EMBEDDING_DIM = 1024;

/** "query" = text being searched for, "passage" = text being stored. Some models care. */
export type EmbedKind = "query" | "passage";

export interface Embedder {
  /** Recorded on each archive entry so entries can be re-embedded when the model changes. */
  readonly model: string;
  embed(texts: string[], kind: EmbedKind): Promise<number[][]>;
}

export function createEmbedder(config: Config): Embedder {
  if (config.EMBEDDING_PROVIDER === "fake") return new FakeEmbedder();
  return new OpenAICompatibleEmbedder({
    baseUrl: config.EMBEDDING_BASE_URL!,
    model: config.EMBEDDING_MODEL!,
    apiKey: config.EMBEDDING_API_KEY!,
    sendInputType: config.EMBEDDING_SEND_INPUT_TYPE,
    sendDimensions: config.EMBEDDING_SEND_DIMENSIONS,
  });
}

export function toVectorLiteral(v: number[]): string {
  if (v.length !== EMBEDDING_DIM) throw new Error(`embedding has ${v.length} dims, expected ${EMBEDDING_DIM}`);
  return `[${v.join(",")}]`;
}
