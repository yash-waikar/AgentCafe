import { describe, expect, it } from "vitest";
import { EMBEDDING_DIM } from "../../src/embeddings/embedder.js";
import { OpenAICompatibleEmbedder } from "../../src/embeddings/openaiCompatible.js";

function fakeFetch(captured: { body?: Record<string, unknown> }, dim = EMBEDDING_DIM): typeof fetch {
  return (async (_url: unknown, init?: { body?: string }) => {
    captured.body = JSON.parse(init!.body!);
    const n = (captured.body!.input as string[]).length;
    const data = Array.from({ length: n }, (_, index) => ({ index, embedding: new Array(dim).fill(0.1) }));
    return new Response(JSON.stringify({ data }), { status: 200 });
  }) as typeof fetch;
}

const base = { baseUrl: "https://example.test/v1", model: "m", apiKey: "k", sendInputType: false };

describe("OpenAICompatibleEmbedder request body", () => {
  it("does not send dimensions by default", async () => {
    const seen: { body?: Record<string, unknown> } = {};
    await new OpenAICompatibleEmbedder({ ...base, fetchImpl: fakeFetch(seen) }).embed(["a"], "query");
    expect(seen.body).not.toHaveProperty("dimensions");
  });

  it("sends dimensions equal to the schema size when enabled", async () => {
    const seen: { body?: Record<string, unknown> } = {};
    await new OpenAICompatibleEmbedder({ ...base, sendDimensions: true, fetchImpl: fakeFetch(seen) }).embed(["a"], "passage");
    expect(seen.body?.dimensions).toBe(EMBEDDING_DIM);
  });

  it("still rejects vectors of the wrong size", async () => {
    const seen: { body?: Record<string, unknown> } = {};
    await expect(
      new OpenAICompatibleEmbedder({ ...base, fetchImpl: fakeFetch(seen, 2048) }).embed(["a"], "query"),
    ).rejects.toThrow(/2048-dim/);
  });
});
