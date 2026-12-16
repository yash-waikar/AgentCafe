/**
 * Embeddings via any OpenAI-compatible POST {baseUrl}/embeddings endpoint
 * (OpenAI, NVIDIA NIM at https://integrate.api.nvidia.com/v1, and others).
 *
 * Inputs are already redacted by the time they reach this class.
 */
import type { EmbedKind, Embedder } from "./embedder.js";
import { EMBEDDING_DIM } from "./embedder.js";

export interface OpenAICompatibleOptions {
  baseUrl: string;
  model: string;
  apiKey: string;
  /** NVIDIA retrieval models require input_type ("query" | "passage"); OpenAI rejects it. */
  sendInputType: boolean;
  /** Ask the model for EMBEDDING_DIM-sized vectors (OpenAI v3 and NVIDIA nemotron-3.5 support it). */
  sendDimensions?: boolean;
  fetchImpl?: typeof fetch;
  maxRetries?: number;
}

export class EmbeddingError extends Error {
  constructor(
    message: string,
    readonly httpStatus?: number,
  ) {
    super(message);
    this.name = "EmbeddingError";
  }
}

export class OpenAICompatibleEmbedder implements Embedder {
  readonly model: string;
  private readonly fetchImpl: typeof fetch;

  constructor(private readonly opts: OpenAICompatibleOptions) {
    this.model = opts.model;
    this.fetchImpl = opts.fetchImpl ?? fetch;
  }

  async embed(texts: string[], kind: EmbedKind): Promise<number[][]> {
    if (texts.length === 0) return [];
    const body: Record<string, unknown> = { model: this.opts.model, input: texts, encoding_format: "float" };
    if (this.opts.sendInputType) body.input_type = kind;
    if (this.opts.sendDimensions) body.dimensions = EMBEDDING_DIM;

    const maxRetries = this.opts.maxRetries ?? 3;
    for (let attempt = 0; ; attempt++) {
      const res = await this.fetchImpl(`${this.opts.baseUrl.replace(/\/$/, "")}/embeddings`, {
        method: "POST",
        headers: { "content-type": "application/json", authorization: `Bearer ${this.opts.apiKey}` },
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(20_000),
      });
      if (res.ok) {
        const json = (await res.json()) as { data?: Array<{ index: number; embedding: number[] }> };
        const data = [...(json.data ?? [])].sort((a, b) => a.index - b.index);
        if (data.length !== texts.length) throw new EmbeddingError("embedding count mismatch");
        for (const d of data)
          if (d.embedding.length !== EMBEDDING_DIM)
            throw new EmbeddingError(
              `model returned ${d.embedding.length}-dim vectors; schema expects ${EMBEDDING_DIM} (see DECISIONS.md)`,
            );
        return data.map((d) => d.embedding);
      }
      const retryable = res.status === 429 || res.status >= 500;
      if (!retryable || attempt >= maxRetries) {
        // Do not include the response body: it may echo the input text.
        throw new EmbeddingError(`embedding request failed with HTTP ${res.status}`, res.status);
      }
      await new Promise((r) => setTimeout(r, 250 * 2 ** attempt + Math.random() * 100));
    }
  }
}
