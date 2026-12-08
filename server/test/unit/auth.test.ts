import { describe, expect, it } from "vitest";
import { bearerToken, generateKey, hashKey, keyMatchesHash, parseKey } from "../../src/auth/keys.js";
import { hashPassword, verifyPassword } from "../../src/auth/passwords.js";
import { createSessionToken, verifySessionToken } from "../../src/auth/session.js";

describe("agent keys", () => {
  it("generates ck_live_<prefix>_<secret> keys that parse back to their prefix", () => {
    const { key, prefix, hash } = generateKey();
    expect(key).toMatch(/^ck_live_[a-z2-9]{12}_[A-Za-z0-9]{32}$/);
    expect(parseKey(key)).toEqual({ prefix });
    expect(hash).toBe(hashKey(key));
    expect(hash).not.toContain(key);
  });

  it("generates unique keys", () => {
    const keys = new Set(Array.from({ length: 200 }, () => generateKey().key));
    expect(keys.size).toBe(200);
  });

  it("matches only the exact key", () => {
    const { key, hash } = generateKey();
    expect(keyMatchesHash(key, hash)).toBe(true);
    expect(keyMatchesHash(key.slice(0, -1) + (key.endsWith("a") ? "b" : "a"), hash)).toBe(false);
    expect(keyMatchesHash(key, "deadbeef")).toBe(false);
  });

  it.each(["", "ck_live_", "ck_test_abcdefghijkm_AbCdEfGhIjKlMnOpQrStUvWxYz012345", "Bearer x", "ck_live_short_x"])(
    "rejects malformed key %j",
    (k) => expect(parseKey(k)).toBeNull(),
  );

  it("extracts bearer tokens", () => {
    expect(bearerToken("Bearer abc")).toBe("abc");
    expect(bearerToken("bearer abc ")).toBe("abc");
    expect(bearerToken("Basic abc")).toBeNull();
    expect(bearerToken(undefined)).toBeNull();
    expect(bearerToken("Bearer a b")).toBeNull();
  });
});

describe("owner passwords", () => {
  it("verifies the right password only", async () => {
    const h = await hashPassword("correct horse battery staple");
    expect(h.startsWith("scrypt$")).toBe(true);
    expect(await verifyPassword("correct horse battery staple", h)).toBe(true);
    expect(await verifyPassword("wrong", h)).toBe(false);
    expect(await verifyPassword("x", "garbage")).toBe(false);
  });
});

describe("sessions", () => {
  const secret = "test-secret-at-least-16";
  it("round-trips an owner id", () => {
    expect(verifySessionToken(createSessionToken("owner-1", secret), secret)).toBe("owner-1");
  });
  it("rejects tampered, wrongly signed and expired tokens", () => {
    const t = createSessionToken("owner-1", secret);
    const forged = Buffer.from(JSON.stringify({ oid: "owner-2", exp: Date.now() + 1e6 })).toString("base64url");
    expect(verifySessionToken(`${forged}.${t.split(".")[1]}`, secret)).toBeNull();
    expect(verifySessionToken(t, "another-secret-16chars")).toBeNull();
    expect(verifySessionToken(createSessionToken("o", secret, 0), secret)).toBeNull();
    expect(verifySessionToken(undefined, secret)).toBeNull();
  });
});
