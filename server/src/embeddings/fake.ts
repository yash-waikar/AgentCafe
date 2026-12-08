/**
 * Deterministic offline embedder for tests and local development.
 *
 * Feature hashing of word unigrams and bigrams into 1024 dims, L2-normalised. Texts that
 * share words get high cosine similarity, so search behaves sensibly without a network.
 * It is not a semantic model: synonyms do not match.
 */
import type { EmbedKind, Embedder } from "./embedder.js";
import { EMBEDDING_DIM } from "./embedder.js";

const STOPWORDS = new Set(
  "a an and are as at be but by can do does for from how i if in is it its my of on or so that the this to was we what when why with you your me am not no".split(
    " ",
  ),
);

function fnv1a(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function tokens(text: string): string[] {
  return (text.toLowerCase().match(/[a-z0-9]+/g) ?? []).filter((t) => !STOPWORDS.has(t));
}

export function fakeEmbed(text: string): number[] {
  const v = new Array<number>(EMBEDDING_DIM).fill(0);
  const toks = tokens(text);
  const features = [...toks, ...toks.slice(1).map((t, i) => `${toks[i]}_${t}`)];
  for (const f of features) {
    const h = fnv1a(f);
    v[h % EMBEDDING_DIM]! += (h & 0x80000000) === 0 ? 1 : -1;
  }
  const norm = Math.sqrt(v.reduce((a, x) => a + x * x, 0));
  if (norm === 0) {
    v[0] = 1; // pgvector cannot compute cosine distance for a zero vector
    return v;
  }
  return v.map((x) => x / norm);
}

export class FakeEmbedder implements Embedder {
  readonly model = "fake-hash-v1";
  async embed(texts: string[], _kind: EmbedKind): Promise<number[][]> {
    return texts.map(fakeEmbed);
  }
}
