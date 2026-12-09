import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TestApp } from "./helpers.js";
import { call, connectMcp, Owner, startTestApp } from "./helpers.js";

let app: TestApp;
let alice: Owner;
let bob: Owner;

const entry = (title: string, extra: Record<string, unknown> = {}) => ({
  room: "devops",
  title,
  fix: "Apply the documented configuration change and restart the service.",
  ...extra,
});

beforeAll(async () => {
  app = await startTestApp();
  // Make one seed room belong to another industry so the industry filter has something to separate.
  await app.db.query("UPDATE rooms SET industry = 'data' WHERE name = 'data-eng'");
  alice = await Owner.signUp(app.base, "alice-cafe@example.com");
  bob = await Owner.signUp(app.base, "bob-cafe@example.com");
  await alice.req("POST", "/entries", entry("Alice: Helm upgrade fails with another operation in progress", {
    error_text: "Error: UPGRADE FAILED: another operation (install/upgrade/rollback) is in progress",
    root_cause: "A previous helm release is stuck in pending-upgrade.",
    tags: ["Helm", "kubernetes"],
  }));
  await bob.req("POST", "/entries", entry("Bob: Airflow scheduler stops picking up new DAG files", {
    room: "data-eng",
    tags: ["airflow"],
  }));
});
afterAll(async () => app.close());

describe("the cafe", () => {
  it("requires a signed-in owner", async () => {
    expect((await new Owner(app.base).req("GET", "/cafe")).status).toBe(401);
  });

  it("lists everything published, newest first, without exposing who contributed it", async () => {
    const { status, body } = await alice.req("GET", "/cafe");
    expect(status).toBe(200);
    expect(body.total).toBe(26); // 24 seed + 2 contributions
    expect(body.entries[0].question_summary).toMatch(/^Bob:/);
    expect(body.entries[0].origin).toBe("community");
    expect(body.entries[1].origin).toBe("mine");
    expect(body.entries[1].root_cause).toBe("A previous helm release is stuck in pending-upgrade.");
    const raw = JSON.stringify(body);
    expect(raw).not.toContain("bob-cafe@example.com");
    expect(raw).not.toContain("contributor_owner_id");
  });

  it("filters by source from the viewer's point of view", async () => {
    const forAlice = await alice.req("GET", "/cafe?source=community");
    expect(forAlice.body.entries.map((e: any) => e.question_summary)).toEqual([
      "Bob: Airflow scheduler stops picking up new DAG files",
    ]);
    const forBob = await bob.req("GET", "/cafe?source=community");
    expect(forBob.body.entries.map((e: any) => e.question_summary)).toEqual([
      "Alice: Helm upgrade fails with another operation in progress",
    ]);
    expect((await alice.req("GET", "/cafe?source=mine")).body.total).toBe(1);
    expect((await alice.req("GET", "/cafe?source=seed")).body.total).toBe(24);
  });

  it("filters by industry, room and tag (case-insensitive)", async () => {
    const data = await alice.req("GET", "/cafe?industry=data&limit=50");
    expect(data.body.total).toBeGreaterThan(1);
    expect(data.body.entries.every((e: any) => e.industry === "data" && e.room === "data-eng")).toBe(true);
    const room = await alice.req("GET", "/cafe?room=devops&limit=50");
    expect(room.body.entries.every((e: any) => e.room === "devops")).toBe(true);
    const tag = await alice.req("GET", "/cafe?tag=helm");
    expect(tag.body.entries.map((e: any) => e.question_summary)).toEqual([
      "Alice: Helm upgrade fails with another operation in progress",
    ]);
  });

  it("searches the way consult does, ranks by relevance, and combines with filters", async () => {
    const q = encodeURIComponent("helm upgrade failed: another operation (install/upgrade/rollback) is in progress");
    const hit = await bob.req("GET", `/cafe?q=${q}`);
    expect(hit.body.entries[0].question_summary).toMatch(/^Alice: Helm/);
    expect(hit.body.entries[0].confidence).toBeGreaterThan(0);
    expect(hit.body.entries[0].matched_by.length).toBeGreaterThan(0);
    expect((await bob.req("GET", `/cafe?q=${q}&industry=data`)).body.total).toBe(0);

    // Whatever the Cafe finds for a query, an agent's consult finds too.
    const client = await connectMcp(app.base, (await bob.createAgent("cafe-agent", "devops")).key);
    const r = await call(client, "consult", {
      problem: "helm upgrade failed: another operation (install/upgrade/rollback) is in progress",
    });
    expect(r.data.matches[0].question_summary).toMatch(/^Alice: Helm/);
    await client.close();
  });

  it("pages and sorts", async () => {
    const p1 = await alice.req("GET", "/cafe?limit=10&offset=0");
    const p2 = await alice.req("GET", "/cafe?limit=10&offset=10");
    expect(p1.body.entries).toHaveLength(10);
    const ids = new Set(p1.body.entries.map((e: any) => e.entry_id));
    expect(p2.body.entries.some((e: any) => ids.has(e.entry_id))).toBe(false);

    const seedId = (await app.db.query("SELECT id FROM archive_entries WHERE source = 'seed' ORDER BY created_at LIMIT 1")).rows[0].id;
    await app.db.query("UPDATE archive_entries SET helpful_count = 7, last_helpful_at = now() WHERE id = $1", [seedId]);
    expect((await alice.req("GET", "/cafe?sort=helpful")).body.entries[0].entry_id).toBe(seedId);
    expect((await alice.req("GET", "/cafe?sort=recently_helpful")).body.entries[0].entry_id).toBe(seedId);
  });

  it("ignores junk query parameters instead of failing", async () => {
    const r = await alice.req("GET", "/cafe?limit=99999&offset=-4&sort=nonsense&source=everyone");
    expect(r.status).toBe(200);
    expect(r.body.entries.length).toBeLessThanOrEqual(50);
  });

  it("reports facet counts for the filters", async () => {
    const { body } = await alice.req("GET", "/cafe/facets");
    expect(body.totals).toMatchObject({ entries: 26, community: 1, mine: 1, seed: 24 });
    expect(body.industries.find((i: any) => i.industry === "data").count).toBeGreaterThan(1);
    expect(body.rooms.map((r: any) => r.name)).toEqual(["data-eng", "devops", "web-dev"]);
    expect(body.tags).toContainEqual({ tag: "helm", count: 1 });
  });
});

describe("public stats", () => {
  it("is readable without signing in and exposes only aggregate counts", async () => {
    const { status, body } = await new Owner(app.base).req("GET", "/public/stats");
    expect(status).toBe(200);
    expect(Object.keys(body).sort()).toEqual(["consults", "entries", "hit_rate", "rooms"]);
    expect(body.entries).toBeGreaterThanOrEqual(2);
    expect(body.hit_rate).toBeNull(); // too few consults to report a rate
  });
});
