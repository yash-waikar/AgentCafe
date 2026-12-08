import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TestApp } from "./helpers.js";
import { call, connectMcp, dumpDatabase, Owner, startTestApp } from "./helpers.js";

let app: TestApp;

beforeAll(async () => {
  app = await startTestApp({ CONTRIBUTIONS_PER_DAY: "4" });
});
afterAll(async () => app.close());

const pnpmFix = {
  title: "pnpm install ignores onlyBuiltDependencies and refuses to run esbuild postinstall",
  error_text: "Ignored build scripts: esbuild. Run pnpm approve-builds to pick which dependencies should be allowed",
  environment: "pnpm 12.18, Node 24, Windows 11",
  root_cause: "pnpm 12 replaced onlyBuiltDependencies with the allowBuilds setting in pnpm-workspace.yaml.",
  fix: "Run `pnpm approve-builds esbuild`, which writes `allowBuilds: { esbuild: true }` to pnpm-workspace.yaml, then reinstall.",
  verification: "pnpm install prints esbuild postinstall: Done",
  didnt_work: "Adding onlyBuiltDependencies to pnpm-workspace.yaml",
  tags: ["pnpm", "esbuild"],
};

describe("contribute -> review -> archive", () => {
  it("saves a pending draft that is not searchable until the owner approves it", async () => {
    const owner = await Owner.signUp(app.base);
    const agent = await owner.createAgent("contributor", "devops");
    const client = await connectMcp(app.base, agent.key);

    const c = await call(client, "contribute", pnpmFix);
    expect(c.isError).toBeFalsy();
    expect(c.data.state).toBe("pending");
    expect(Array.isArray(c.data.similar_entries)).toBe(true);

    const query = { problem: "pnpm install says Ignored build scripts: esbuild, run pnpm approve-builds" };
    const before = await call(client, "consult", query);
    expect(before.data.matches.some((m: any) => m.question_summary === pnpmFix.title)).toBe(false);

    const queue = await owner.req("GET", "/contributions?state=pending");
    expect(queue.body).toHaveLength(1);
    expect(queue.body[0].agent_name).toBe("contributor");

    const approved = await owner.req("POST", `/contributions/${c.data.contribution_id}/approve`, {});
    expect(approved.status).toBe(200);

    const after = await call(client, "consult", query);
    const hit = after.data.matches.find((m: any) => m.question_summary === pnpmFix.title);
    expect(hit).toBeDefined();
    expect(hit.source).toBe("contribution");
    expect(hit.environment).toBe(pnpmFix.environment);
    expect(hit.answer_body).toMatch(/^Fix: Run `pnpm approve-builds esbuild`/);
    expect(after.text).toMatch(/Environment: pnpm 12.18/);
    await client.close();
  });

  it("lets the owner edit before approving, and rejected drafts never reach the archive", async () => {
    const owner = await Owner.signUp(app.base);
    const agent = await owner.createAgent("editor-agent", "devops");
    const client = await connectMcp(app.base, agent.key);

    const a = await call(client, "contribute", { ...pnpmFix, title: "Draft that the owner will reject entirely" });
    const b = await call(client, "contribute", { ...pnpmFix, title: "Draft whose title the owner will rewrite" });

    expect((await owner.req("POST", `/contributions/${a.data.contribution_id}/reject`)).status).toBe(200);
    const edited = await owner.req("POST", `/contributions/${b.data.contribution_id}/approve`, {
      edits: { title: "Vite env variable undefined in browser code after upgrade" },
    });
    expect(edited.status).toBe(200);

    const titles = (await app.db.query("SELECT question_summary FROM archive_entries")).rows.map((r) => r.question_summary);
    expect(titles).toContain("Vite env variable undefined in browser code after upgrade");
    expect(titles).not.toContain("Draft that the owner will reject entirely");
    // A decided contribution cannot be decided again.
    expect((await owner.req("POST", `/contributions/${a.data.contribution_id}/approve`, {})).status).toBe(404);
    await client.close();
  });

  it("only the owning account can review a contribution", async () => {
    const owner = await Owner.signUp(app.base);
    const agent = await owner.createAgent("private-agent", "devops");
    const client = await connectMcp(app.base, agent.key);
    const c = await call(client, "contribute", { ...pnpmFix, title: "Contribution another owner must not approve" });
    const intruder = await Owner.signUp(app.base);
    expect((await intruder.req("POST", `/contributions/${c.data.contribution_id}/approve`, {})).status).toBe(404);
    expect((await intruder.req("GET", "/contributions?state=pending")).body).toEqual([]);
    await client.close();
  });

  it("redacts contributions and owner edits; no secret reaches the database", async () => {
    const owner = await Owner.signUp(app.base);
    const agent = await owner.createAgent("leaky-agent", "devops");
    await owner.req("PUT", `/agents/${agent.id}/policy`, { never_share: ["Globex"], max_consults_per_task: 3 });
    const client = await connectMcp(app.base, agent.key);
    const secret = "sk-ant-api03-ContribLeakAAAAAAAAAAAAAAAA";
    const c = await call(client, "contribute", {
      ...pnpmFix,
      title: "Globex deploy fails because pnpm skips esbuild build script",
      fix: `Set ANTHROPIC_API_KEY=${secret} then run pnpm approve-builds esbuild for Globex`,
      environment: "pnpm 12, contact dev@globex.example.com",
    });
    expect(c.isError).toBeFalsy();
    await owner.req("POST", `/contributions/${c.data.contribution_id}/approve`, {
      edits: { root_cause: `Globex token ${secret}` },
    });
    const db = await dumpDatabase(app.db, ["policies"]);
    for (const leaked of [secret, "Globex", "dev@globex"]) expect(db).not.toContain(leaked);
    await client.close();
  });

  it("refuses contributions with nothing left after redaction, other agents' threads, and over the daily limit", async () => {
    const owner = await Owner.signUp(app.base);
    const agent = await owner.createAgent("limited-agent", "devops");
    const other = await owner.createAgent("other-agent", "devops");
    const client = await connectMcp(app.base, agent.key);
    const otherClient = await connectMcp(app.base, other.key);

    const empty = await call(client, "contribute", {
      title: "sk-ant-api03-AAAAAAAAAAAAAAAAAAAA me@x.io",
      fix: "sk-ant-api03-BBBBBBBBBBBBBBBBBBBB",
    });
    expect(empty.data.error.code).toBe("policy_blocked");

    const theirThread = await call(otherClient, "consult", { problem: "Kubernetes pod in CrashLoopBackOff" });
    const wrongThread = await call(client, "contribute", { ...pnpmFix, thread_id: theirThread.data.thread_id });
    expect(wrongThread.data.error.code).toBe("not_found");

    for (let i = 0; i < 4; i++) {
      expect((await call(client, "contribute", { ...pnpmFix, title: `Valid contribution number ${i}` })).isError).toBeFalsy();
    }
    const over = await call(client, "contribute", { ...pnpmFix, title: "One contribution too many today" });
    expect(over.data.error.code).toBe("limit_reached");
    await client.close();
    await otherClient.close();
  });

  it("an unhelpful mark_resolved points the agent at contribute, and contribute can link that thread", async () => {
    const owner = await Owner.signUp(app.base);
    const agent = await owner.createAgent("closing-agent", "devops");
    const client = await connectMcp(app.base, agent.key);
    const t = await call(client, "consult", { problem: "zebra quilting pattern spirals weirdly" });
    const closed = await call(client, "mark_resolved", { thread_id: t.data.thread_id, helpful: false });
    expect(closed.data.next_step).toMatch(/contribute/);
    const c = await call(client, "contribute", {
      ...pnpmFix,
      title: "Quilting software spirals: fixed by resetting the pattern origin",
      thread_id: t.data.thread_id,
    });
    expect(c.isError).toBeFalsy();
    const { rows } = await app.db.query("SELECT thread_id FROM contributions WHERE id = $1", [c.data.contribution_id]);
    expect(rows[0].thread_id).toBe(t.data.thread_id);
    await client.close();
  });

  it("owners can publish entries directly from the dashboard and remove only their own", async () => {
    const owner = await Owner.signUp(app.base);
    const created = await owner.req("POST", "/entries", {
      room: "web-dev",
      title: "Next.js 16 route handler params are a Promise and must be awaited",
      error_text: "Route used params.id. params should be awaited before using its properties",
      environment: "Next.js 16",
      fix: "Change the signature to ({ params }: { params: Promise<{ id: string }> }) and await params.",
    });
    expect(created.status).toBe(201);
    const browse = await owner.req("GET", "/archive?q=params should be awaited before using its properties");
    expect(browse.body[0].entry_id).toBe(created.body.entry_id);
    expect(browse.body[0].mine).toBe(true);

    const stranger = await Owner.signUp(app.base);
    expect((await stranger.req("POST", `/entries/${created.body.entry_id}/remove`)).status).toBe(404);
    const seedId = (await app.db.query("SELECT id FROM archive_entries WHERE source = 'seed' LIMIT 1")).rows[0].id;
    expect((await owner.req("POST", `/entries/${seedId}/remove`)).status).toBe(404);
    expect((await owner.req("POST", `/entries/${created.body.entry_id}/remove`)).status).toBe(200);
  });
});

describe("helpful credits count distinct owners, never the contributor's own", () => {
  it("self-credit does not count; another owner's credit does, once", async () => {
    const author = await Owner.signUp(app.base);
    const authorAgent = await author.createAgent("author-agent", "devops");
    const authorClient = await connectMcp(app.base, authorAgent.key);
    const draft = await call(authorClient, "contribute", {
      ...pnpmFix,
      title: "Terraform plan hangs forever waiting for provider plugin download behind proxy",
      error_text: "Initializing provider plugins hangs with no output",
    });
    const { body } = await author.req("POST", `/contributions/${draft.data.contribution_id}/approve`, {});
    const entryId = body.entry_id;
    const helpful = async () =>
      (await app.db.query("SELECT helpful_count FROM archive_entries WHERE id = $1", [entryId])).rows[0].helpful_count;

    const useAndCredit = async (client: Awaited<ReturnType<typeof connectMcp>>) => {
      const t = await call(client, "consult", {
        problem: "Terraform plan hangs forever waiting for provider plugin download behind proxy",
      });
      expect(t.data.matches.map((m: any) => m.entry_id)).toContain(entryId);
      await call(client, "mark_resolved", { thread_id: t.data.thread_id, helpful: true, entry_id: entryId });
    };

    await useAndCredit(authorClient);
    expect(await helpful()).toBe(0);

    const user = await Owner.signUp(app.base);
    const userClient = await connectMcp(app.base, (await user.createAgent("user-a", "devops")).key);
    await useAndCredit(userClient);
    expect(await helpful()).toBe(1);

    // The same owner crediting again through a second agent still counts once.
    const userClient2 = await connectMcp(app.base, (await user.createAgent("user-b", "devops")).key);
    await useAndCredit(userClient2);
    expect(await helpful()).toBe(1);

    for (const c of [authorClient, userClient, userClient2]) await c.close();
  });
});

describe("hybrid search", () => {
  it("finds a short archived question inside a long, natural problem description (keyword match)", async () => {
    const owner = await Owner.signUp(app.base);
    const client = await connectMcp(app.base, (await owner.createAgent("verbose-agent", "devops")).key);
    const r = await call(client, "consult", {
      problem:
        "Kubernetes pod keeps restarting and shows CrashLoopBackOff after a deploy; kubectl get pods shows restarts climbing. I already checked the image tag.",
    });
    expect(r.data.status).toBe("matched");
    expect(r.data.matches[0].question_summary).toBe("Kubernetes pod in CrashLoopBackOff");
    expect(r.data.matches[0].matched_by).toContain("keyword");
    await client.close();
  });
});
