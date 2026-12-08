import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { TestApp } from "./helpers.js";
import { call, connectMcp, dumpDatabase, Owner, startTestApp } from "./helpers.js";

let app: TestApp;
let owner: Owner;

beforeAll(async () => {
  app = await startTestApp();
  owner = await Owner.signUp(app.base);
});
afterAll(async () => app.close());

describe("a secret passed to consult never reaches the database or the logs", () => {
  const SECRETS = {
    anthropicKey: "sk-ant-api03-LeakCheckAAAAAAAAAAAAAAAAAAAAAAAA",
    password: "Hunter2-LeakCheck-pw",
    email: "leak.check.person@initech-example.com",
    client: "Initech",
    jwt: "eyJhbGciOiJIUzI1NiJ9.eyJsZWFrIjoiY2hlY2sifQ.LeakCheckSignatureValue123",
    awsKey: "AKIALEAKCHECK0000000",
    pem: "MIIEpAIBAAKCAQEAleakcheckPrivateKeyMaterial",
  };

  it("redacts problem, context, tags, task_id and follow-ups before storage and logging", async () => {
    const agent = await owner.createAgent("secret-agent", "devops");
    const policy = await owner.req("PUT", `/agents/${agent.id}/policy`, {
      never_share: ["Initech"],
      max_consults_per_task: 3,
    });
    expect(policy.status).toBe(200);

    // Capture everything written to the console as well as the app logger.
    const captured: string[] = [];
    const grab = (...args: unknown[]) => void captured.push(args.map(String).join(" "));
    const spies = [
      vi.spyOn(process.stdout, "write").mockImplementation((c: any) => (grab(c), true)),
      vi.spyOn(process.stderr, "write").mockImplementation((c: any) => (grab(c), true)),
      ...(["log", "info", "warn", "error", "debug"] as const).map((m) => vi.spyOn(console, m).mockImplementation(grab)),
    ];

    try {
      const client = await connectMcp(app.base, agent.key);
      const c = await call(client, "consult", {
        problem: `Docker compose for ${SECRETS.client} fails: port 5432 is already allocated. ANTHROPIC_API_KEY=${SECRETS.anthropicKey} and db password: ${SECRETS.password}`,
        context: `Contact ${SECRETS.email}. Token ${SECRETS.jwt}. AWS ${SECRETS.awsKey}.\n-----BEGIN RSA PRIVATE KEY-----\n${SECRETS.pem}\n-----END RSA PRIVATE KEY-----`,
        tags: ["docker", SECRETS.client],
        task_id: `deploy-${SECRETS.client}`,
      });
      expect(c.isError).toBeFalsy();
      expect(c.data.status).toBe("matched");

      const f = await call(client, "follow_up", {
        thread_id: c.data.thread_id,
        message: `Tried again with password=${SECRETS.password} for ${SECRETS.client}, emailed ${SECRETS.email}`,
      });
      expect(f.isError).toBeFalsy();
      await client.close();
    } finally {
      for (const s of spies) s.mockRestore();
    }

    // policies.never_share is the owner's own configuration and must hold the terms to redact them,
    // so it is excluded here; every table that holds agent-sent data is scanned.
    const db = await dumpDatabase(app.db, ["policies"]);
    const policyRow = await app.db.query("SELECT never_share FROM policies WHERE agent_id = $1", [agent.id]);
    expect(policyRow.rows[0].never_share).toEqual(["Initech"]);
    const logs = [...app.logs, ...captured].join("\n");
    // The redacted text was stored (so the check is meaningful)...
    expect(db).toContain("port 5432 is already allocated");
    expect(db).toContain("[SECRET]");
    expect(db).toContain("[REDACTED]");
    // ...and none of the originals were, anywhere.
    for (const [name, secret] of Object.entries(SECRETS)) {
      expect(db, `${name} found in database`).not.toContain(secret);
      expect(logs, `${name} found in logs`).not.toContain(secret);
    }
    // Redaction counts are stored by type.
    const { rows } = await app.db.query<{ redactions: Record<string, number> }>(
      "SELECT redactions FROM messages WHERE kind = 'question' ORDER BY created_at DESC LIMIT 1",
    );
    expect(rows[0]!.redactions).toMatchObject({ never_share: 1, email: 1, private_key: 1 });
    // The activity log records that the calls happened, not their arguments.
    const calls = await app.db.query("SELECT * FROM tool_calls");
    expect(Object.keys(calls.rows[0]).sort()).toEqual(
      ["agent_id", "created_at", "duration_ms", "id", "status", "thread_id", "tool"].sort(),
    );
  });

  it("does not echo request bodies in errors for malformed JSON", async () => {
    const agent = await owner.createAgent("malformed-agent", "devops");
    const res = await fetch(`${app.base}/mcp`, {
      method: "POST",
      headers: {
        authorization: `Bearer ${agent.key}`,
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
      },
      body: `{"broken": "${SECRETS.anthropicKey}`,
    });
    expect(res.status).toBe(400);
    expect(await res.text()).not.toContain(SECRETS.anthropicKey);
    expect(app.logs.join("\n")).not.toContain(SECRETS.anthropicKey);
  });
});

describe("rejecting bad keys", () => {
  const rawCall = (key?: string) =>
    fetch(`${app.base}/mcp`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        accept: "application/json, text/event-stream",
        ...(key === undefined ? {} : { authorization: `Bearer ${key}` }),
      },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
    });

  it("rejects a missing key", async () => {
    const res = await rawCall();
    expect(res.status).toBe(401);
    expect(((await res.json()) as any).error.data.code).toBe("unauthorized");
  });

  it("rejects malformed and wrong keys", async () => {
    const agent = await owner.createAgent("wrong-key-agent", "devops");
    const tampered = agent.key.slice(0, -4) + (agent.key.endsWith("AAAA") ? "BBBB" : "AAAA");
    for (const k of ["garbage", "ck_live_aaaaaaaaaaaa_AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA", tampered]) {
      expect((await rawCall(k)).status).toBe(401);
    }
    expect((await rawCall(agent.key)).status).toBe(200);
    await expect(connectMcp(app.base, tampered)).rejects.toThrow();
  });

  it("rejects a revoked key, and a rotated key replaces the old one", async () => {
    const agent = await owner.createAgent("revoke-agent", "devops");
    expect((await rawCall(agent.key)).status).toBe(200);

    expect((await owner.req("POST", `/agents/${agent.id}/revoke`)).status).toBe(200);
    expect((await rawCall(agent.key)).status).toBe(401);

    const rotated = await owner.req("POST", `/agents/${agent.id}/rotate`);
    expect(rotated.status).toBe(200);
    expect((await rawCall(agent.key)).status).toBe(401);
    expect((await rawCall(rotated.body.key)).status).toBe(200);
  });

  it("stores only a hash of the key", async () => {
    const agent = await owner.createAgent("hash-agent", "devops");
    expect(await dumpDatabase(app.db)).not.toContain(agent.key);
  });

  it("does not let one owner manage another owner's agent", async () => {
    const agent = await owner.createAgent("owned-agent", "devops");
    const intruder = await Owner.signUp(app.base);
    expect((await intruder.req("POST", `/agents/${agent.id}/revoke`)).status).toBe(404);
    expect((await intruder.req("GET", `/agents/${agent.id}/activity`)).status).toBe(404);
  });
});
