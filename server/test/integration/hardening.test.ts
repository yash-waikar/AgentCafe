import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { loadConfig } from "../../src/config.js";
import { migrate } from "../../src/db/migrate.js";
import { createPool } from "../../src/db/pool.js";
import { RateLimiter } from "../../src/http/security.js";
import type { TestApp } from "./helpers.js";
import { Owner, startTestApp, TEST_DB_URL } from "./helpers.js";

const prod = {
  DATABASE_URL: "postgres://x/y",
  NODE_ENV: "production",
  SESSION_SECRET: "a-long-random-secret-value-1234",
  COOKIE_SECURE: "true",
  ALLOWED_HOSTS: "cafe.example.com",
  PUBLIC_BASE_URL: "https://cafe.example.com",
  EMBEDDING_PROVIDER: "openai-compatible",
  EMBEDDING_BASE_URL: "https://embed.example.com/v1",
  EMBEDDING_MODEL: "m",
  EMBEDDING_API_KEY: "k",
};

describe("production config", () => {
  it("accepts a safe production configuration", () => {
    expect(loadConfig(prod).NODE_ENV).toBe("production");
  });

  it.each([
    ["fake embeddings", { EMBEDDING_PROVIDER: "fake" }, /fake/],
    ["a placeholder session secret", { SESSION_SECRET: "dev-only-session-secret-change-me" }, /SESSION_SECRET/],
    ["insecure cookies", { COOKIE_SECURE: "false" }, /COOKIE_SECURE/],
    ["no allowed hosts", { ALLOWED_HOSTS: "" }, /ALLOWED_HOSTS/],
    ["an http public URL", { PUBLIC_BASE_URL: "http://cafe.example.com" }, /https/],
  ])("refuses %s", (_n, override, re) => {
    expect(() => loadConfig({ ...prod, ...override })).toThrow(re);
  });

  it("derives host and public URL from Render's hostname unless set explicitly", () => {
    const { ALLOWED_HOSTS: _h, PUBLIC_BASE_URL: _u, ...rest } = prod;
    const c = loadConfig({ ...rest, RENDER_EXTERNAL_HOSTNAME: "agent-cafe.onrender.com" });
    expect(c.ALLOWED_HOSTS).toEqual(["agent-cafe.onrender.com"]);
    expect(c.PUBLIC_BASE_URL).toBe("https://agent-cafe.onrender.com");
    const custom = loadConfig({ ...prod, RENDER_EXTERNAL_HOSTNAME: "agent-cafe.onrender.com" });
    expect(custom.ALLOWED_HOSTS).toEqual(["cafe.example.com"]);
    expect(custom.PUBLIC_BASE_URL).toBe("https://cafe.example.com");
  });

  it("does not apply those rules outside production", () => {
    expect(() => loadConfig({ DATABASE_URL: "postgres://x/y", SESSION_SECRET: "dev-only-session-secret-change-me" })).not.toThrow();
  });
});

describe("rate limiter", () => {
  it("allows up to the limit, then reports how long to wait, then resets", () => {
    const l = new RateLimiter(3, 1000);
    expect([1, 2, 3].map(() => l.take("a", 0))).toEqual([0, 0, 0]);
    expect(l.take("a", 10)).toBeGreaterThan(0);
    expect(l.take("b", 10)).toBe(0); // other keys are independent
    expect(l.take("a", 1001)).toBe(0); // new window
  });
});

describe("http hardening", () => {
  let app: TestApp;
  beforeAll(async () => {
    app = await startTestApp({ AUTH_ATTEMPTS_PER_15_MIN: "3" });
  });
  afterAll(async () => app.close());

  it("sends security headers and a request id", async () => {
    const res = await fetch(`${app.base}/healthz`);
    expect(res.headers.get("content-security-policy")).toContain("frame-ancestors 'none'");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers.get("strict-transport-security")).toBeNull(); // not HTTPS in this test
  });

  it("separates liveness from readiness", async () => {
    expect((await fetch(`${app.base}/healthz`)).status).toBe(200);
    expect(await (await fetch(`${app.base}/readyz`)).json()).toEqual({ status: "ready" });
  });

  it("logs requests by path only, never the query string or body", async () => {
    await fetch(`${app.base}/api/me?secret=hunter2`);
    const find = () => app.logs.find((l) => l.includes('"http_request"') && l.includes("/api/me"));
    await vi.waitFor(() => expect(find()).toBeTruthy()); // written just after the response finishes
    expect(find()).not.toContain("hunter2");
  });

  it("rate-limits sign-in attempts per client and answers 429 with Retry-After", async () => {
    const o = new Owner(app.base);
    const codes: number[] = [];
    for (let i = 0; i < 5; i++) codes.push((await o.req("POST", "/login", { email: "nobody@example.com", password: "wrong-password" })).status);
    expect(codes.slice(0, 3)).toEqual([401, 401, 401]);
    expect(codes.slice(3)).toEqual([429, 429]);
    const res = await fetch(`${app.base}/api/login`, { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThan(0);
  });
});

describe("database", () => {
  it("runs migrations once even when several instances start together", async () => {
    const db = createPool(TEST_DB_URL);
    await db.query("DROP SCHEMA IF EXISTS public CASCADE; CREATE SCHEMA public;");
    const results = await Promise.all([migrate(db), migrate(db), migrate(db)]);
    expect(results.filter((r) => r.length > 0)).toHaveLength(1); // exactly one applied them
    await db.end();
  });

  it("widens the vector search so a pool of 50 really comes back", async () => {
    const db = createPool(TEST_DB_URL, { hnswEfSearch: 100 });
    const { rows } = await db.query("SHOW hnsw.ef_search");
    expect(rows[0]["hnsw.ef_search"]).toBe("100");
    const it = await db.query("SHOW hnsw.iterative_scan");
    expect(it.rows[0]["hnsw.iterative_scan"]).toBe("strict_order");
    await db.end();
  });
});
