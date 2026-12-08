/** Stateless dashboard sessions: base64url(JSON payload) + "." + HMAC-SHA256. */
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_COOKIE = "cafe_session";
const TTL_MS = 7 * 24 * 60 * 60 * 1000;

interface Payload {
  oid: string;
  exp: number;
}

function sign(data: string, secret: string): string {
  return createHmac("sha256", secret).update(data).digest("base64url");
}

export function createSessionToken(ownerId: string, secret: string, now = Date.now()): string {
  const data = Buffer.from(JSON.stringify({ oid: ownerId, exp: now + TTL_MS } satisfies Payload)).toString(
    "base64url",
  );
  return `${data}.${sign(data, secret)}`;
}

export function verifySessionToken(token: string | undefined, secret: string, now = Date.now()): string | null {
  if (!token) return null;
  const [data, mac] = token.split(".");
  if (!data || !mac) return null;
  const expected = Buffer.from(sign(data, secret));
  const actual = Buffer.from(mac);
  if (expected.length !== actual.length || !timingSafeEqual(expected, actual)) return null;
  try {
    const p = JSON.parse(Buffer.from(data, "base64url").toString("utf8")) as Payload;
    return typeof p.oid === "string" && p.exp > now ? p.oid : null;
  } catch {
    return null;
  }
}

export const SESSION_MAX_AGE_MS = TTL_MS;
