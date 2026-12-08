import { describe, expect, it } from "vitest";
import { checkLimits } from "../../src/limits/limits.js";

const settings = { maxPerTask: 3, maxPerHour: 30 };

describe("per-task limit", () => {
  it("allows consults below the task limit", () => {
    expect(checkLimits({ taskCount: 2, hourlyCount: 2 }, settings)).toEqual({ ok: true });
  });
  it("blocks the consult that would exceed the task limit", () => {
    expect(checkLimits({ taskCount: 3, hourlyCount: 3 }, settings)).toEqual({ ok: false, which: "task", limit: 3 });
  });
  it("respects a per-agent configured task limit", () => {
    expect(checkLimits({ taskCount: 3, hourlyCount: 3 }, { ...settings, maxPerTask: 5 })).toEqual({ ok: true });
    expect(checkLimits({ taskCount: 1, hourlyCount: 1 }, { ...settings, maxPerTask: 1 })).toMatchObject({
      ok: false,
      which: "task",
    });
  });
  it("does not apply when no task_id was given", () => {
    expect(checkLimits({ taskCount: null, hourlyCount: 10 }, settings)).toEqual({ ok: true });
  });
});

describe("per-agent hourly limit", () => {
  it("allows the 30th consult and blocks the 31st", () => {
    expect(checkLimits({ taskCount: null, hourlyCount: 29 }, settings)).toEqual({ ok: true });
    expect(checkLimits({ taskCount: null, hourlyCount: 30 }, settings)).toEqual({
      ok: false,
      which: "hourly",
      limit: 30,
    });
  });
  it("applies even when the agent rotates task_ids to dodge the task limit", () => {
    expect(checkLimits({ taskCount: 0, hourlyCount: 30 }, settings)).toMatchObject({ ok: false, which: "hourly" });
  });
});
