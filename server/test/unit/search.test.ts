import { describe, expect, it } from "vitest";
import { keywordCoverage } from "../../src/archive/search.js";
import { composeAnswerBody, redactFields } from "../../src/cafe/contributions.js";

describe("keywordCoverage", () => {
  it("is the share of the entry's terms present in the query", () => {
    expect(keywordCoverage(["kubernet", "pod", "crashloopbackoff"], ["my", "kubernet", "pod", "crashloopbackoff", "x"])).toBe(1);
    expect(keywordCoverage(["a", "b", "c", "d"], ["a", "b", "c"])).toBe(0.75);
  });
  it("requires a minimum number of shared terms", () => {
    expect(keywordCoverage(["a", "b"], ["a", "b"])).toBe(0);
    expect(keywordCoverage(["a", "b", "c"], ["a", "b"])).toBe(0);
  });
  it("handles empty input and duplicates", () => {
    expect(keywordCoverage([], ["a"])).toBe(0);
    expect(keywordCoverage(["a", "a", "b", "c"], ["a", "b", "c"])).toBe(1);
  });
});

describe("contribution helpers", () => {
  it("redacts every field including tags, and counts by type", () => {
    const { fields, counts } = redactFields(
      {
        title: "Deploy for Initech fails with 401",
        error_text: "Authorization: Bearer abcdefgh12345678",
        fix: "Rotate the key sk-ant-api03-QQQQQQQQQQQQQQQQQQQQ and mail ops@initech.com",
        tags: ["initech"],
      },
      ["Initech"],
    );
    expect(JSON.stringify(fields)).not.toMatch(/Initech|abcdefgh12345678|QQQQQQ|ops@/i);
    expect(fields.tags).toEqual(["[REDACTED]"]);
    expect(counts.never_share).toBe(2);
  });

  it("composes the answer body from structured fields, skipping empty ones", () => {
    expect(composeAnswerBody({ fix: "Do X", verification: "Run Y" })).toBe("Fix: Do X\nVerify: Run Y");
  });
});
