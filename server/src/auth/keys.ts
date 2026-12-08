/**
 * Agent API keys: ck_live_<prefix>_<secret>.
 *
 * The prefix (12 chars, lowercase base32) is stored in plain text for lookup.
 * Only a SHA-256 hash of the full key is stored. Keys carry ~190 bits of randomness,
 * so a fast hash is sufficient: there is nothing to brute-force (see DECISIONS.md).
 */
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

const PREFIX_ALPHABET = "abcdefghijkmnpqrstuvwxyz23456789"; // 32 chars, no 0/1/l/o
const SECRET_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789"; // 62 chars
const PREFIX_LEN = 12;
const SECRET_LEN = 32;
const KEY_RE = new RegExp(`^ck_live_([${PREFIX_ALPHABET}]{${PREFIX_LEN}})_([A-Za-z0-9]{${SECRET_LEN}})$`);

function randomString(alphabet: string, length: number): string {
  // Rejection sampling avoids modulo bias.
  const out: string[] = [];
  const limit = 256 - (256 % alphabet.length);
  while (out.length < length) {
    for (const b of randomBytes(length * 2)) {
      if (b < limit) out.push(alphabet[b % alphabet.length]!);
      if (out.length === length) break;
    }
  }
  return out.join("");
}

export interface GeneratedKey {
  key: string;
  prefix: string;
  hash: string;
}

export function generateKey(): GeneratedKey {
  const prefix = randomString(PREFIX_ALPHABET, PREFIX_LEN);
  const secret = randomString(SECRET_ALPHABET, SECRET_LEN);
  const key = `ck_live_${prefix}_${secret}`;
  return { key, prefix, hash: hashKey(key) };
}

export function hashKey(key: string): string {
  return createHash("sha256").update(key, "utf8").digest("hex");
}

/** Returns the prefix if the string is shaped like a key, else null. */
export function parseKey(key: string): { prefix: string } | null {
  const m = KEY_RE.exec(key);
  return m ? { prefix: m[1]! } : null;
}

export function keyMatchesHash(key: string, storedHash: string): boolean {
  const a = Buffer.from(hashKey(key), "hex");
  const b = Buffer.from(storedHash, "hex");
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Extract the token from "Authorization: Bearer <token>". */
export function bearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const m = /^Bearer\s+(\S+)\s*$/i.exec(header);
  return m ? m[1]! : null;
}
