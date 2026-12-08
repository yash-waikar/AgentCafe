import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { TestApp } from "./helpers.js";
import { call, connectMcp, Owner, startTestApp } from "./helpers.js";

let app: TestApp;
let owner: Owner;

beforeAll(async () => {
  app = await startTestApp({ HOURLY_CONSULT_LIMIT: "6" });
  owner = await Owner.signUp(app.base);
});
afterAll(async () => app.close());

const problem = "Kubernetes pod in CrashLoopBackOff";

describe("consult limits against the real database", () => {
  it("per-task limit: the 4th consult for one task_id is refused; other tasks still work", async () => {
    const agent = await owner.createAgent("task-limit-agent", "devops");
    const client = await connectMcp(app.base, agent.key);
    for (let i = 0; i < 3; i++) {
      expect((await call(client, "consult", { problem, task_id: "T-1" })).isError).toBeFalsy();
    }
    const fourth = await call(client, "consult", { problem, task_id: "T-1" });
    expect(fourth.isError).toBe(true);
    expect(fourth.data.error.code).toBe("limit_reached");
    expect((await call(client, "consult", { problem, task_id: "T-2" })).isError).toBeFalsy();

    const { rows } = await app.db.query<{ status: string }>(
      "SELECT status FROM tool_calls WHERE agent_id = $1 ORDER BY id",
      [agent.id],
    );
    expect(rows.map((r) => r.status)).toEqual(["ok", "ok", "ok", "limit_reached", "ok"]);
    await client.close();
  });

  it("per-task limit is configurable per agent", async () => {
    const agent = await owner.createAgent("task-limit-1", "devops");
    await owner.req("PUT", `/agents/${agent.id}/policy`, { never_share: [], max_consults_per_task: 1 });
    const client = await connectMcp(app.base, agent.key);
    expect((await call(client, "consult", { problem, task_id: "X" })).isError).toBeFalsy();
    expect((await call(client, "consult", { problem, task_id: "X" })).data.error.code).toBe("limit_reached");
    await client.close();
  });

  it("hourly limit applies across task_ids and without task_ids", async () => {
    const agent = await owner.createAgent("hourly-agent", "devops");
    const client = await connectMcp(app.base, agent.key);
    for (let i = 0; i < 6; i++) {
      const r = await call(client, "consult", { problem, ...(i % 2 ? { task_id: `t-${i}` } : {}) });
      expect(r.isError).toBeFalsy();
    }
    const seventh = await call(client, "consult", { problem, task_id: "fresh-task" });
    expect(seventh.data.error.code).toBe("limit_reached");
    expect(seventh.data.error.message).toMatch(/per hour/);
    await client.close();
  });

  it("concurrent consults cannot overshoot the task limit", async () => {
    const agent = await owner.createAgent("race-agent", "devops");
    const client = await connectMcp(app.base, agent.key);
    const results = await Promise.all(
      Array.from({ length: 6 }, () => call(client, "consult", { problem, task_id: "RACE" })),
    );
    expect(results.filter((r) => !r.isError).length).toBe(3);
    expect(results.filter((r) => r.data.error?.code === "limit_reached").length).toBe(3);
    await client.close();
  });
});
