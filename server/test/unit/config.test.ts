import { describe, expect, it } from "vitest";
import { loadConfig } from "../../src/config.js";

const base = { DATABASE_URL: "postgres://x", SESSION_SECRET: "0123456789abcdef" };

describe("config", () => {
  it("treats empty values from .env as unset", () => {
    const c = loadConfig({ ...base, EMBEDDING_BASE_URL: "", EMBEDDING_MODEL: " ", MATCH_THRESHOLD: "" });
    expect(c.EMBEDDING_PROVIDER).toBe("fake");
    expect(c.matchThreshold).toBe(0.3);
  });

  it("requires provider settings for openai-compatible", () => {
    expect(() => loadConfig({ ...base, EMBEDDING_PROVIDER: "openai-compatible" })).toThrow(/EMBEDDING_BASE_URL/);
  });

  it("rejects a short session secret", () => {
    expect(() => loadConfig({ ...base, SESSION_SECRET: "short" })).toThrow(/SESSION_SECRET/);
  });
});
