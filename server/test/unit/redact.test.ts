import { describe, expect, it } from "vitest";
import { isEffectivelyEmpty, mergeCounts, redact } from "../../src/redact/redact.js";

/** Assert the secret is gone, a placeholder took its place, and the type was counted. */
function expectRedacted(input: string, secret: string, type: string, placeholder = "[SECRET]") {
  const r = redact(input);
  expect(r.text).not.toContain(secret);
  expect(r.text).toContain(placeholder);
  expect(r.counts[type as keyof typeof r.counts]).toBeGreaterThanOrEqual(1);
  return r;
}

describe("redact: nothing to redact", () => {
  const clean = [
    "My React useEffect runs twice in development. How do I stop the double fetch?",
    "Postgres query planner ignores my index on created_at when I use ORDER BY ... LIMIT 10.",
    "TypeError: Cannot read properties of undefined (reading 'map') at src/components/List.tsx:42",
    "How do I configure a token bucket rate limiter in nginx?",
    "The password reset flow sends two emails instead of one.",
    "Running `docker compose up` fails with: port 5432 is already allocated",
    "pip install fails on python 3.12 with error: Microsoft Visual C++ 14.0 is required",
    "Use path src/server/handlers/authentication_middleware_helpers.ts for the change",
    "",
  ];
  it.each(clean)("leaves clean text unchanged: %s", (text) => {
    const r = redact(text);
    expect(r.text).toBe(text);
    expect(r.total).toBe(0);
    expect(r.counts).toEqual({});
  });
});

describe("redact: API keys with known prefixes", () => {
  const cases: Array<[string, string]> = [
    ["anthropic", "sk-ant-api03-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789-_abcdEFGH"],
    ["openai", "sk-proj-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcd"],
    ["openai legacy", "sk-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789abcdEFGH"],
    ["nvidia", "nvapi-AbCdEfGhIjKlMnOpQrStUvWxYz0123456789_-xyz"],
    ["github classic", "ghp_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789"],
    ["github fine-grained", "github_pat_11ABCDEFG0123456789_abcdefghijklmnopqrstuvwxyz"],
    ["gitlab", "glpat-AbCdEfGhIjKlMnOpQrSt"],
    ["slack", "xoxb" + "-123456789012-1234567890123-AbCdEfGhIjKlMnOp"],
    ["aws access key id", "AKIAIOSFODNN7EXAMPLE"],
    ["google api key", "AIzaSyA-1234567890abcdefghijklmnopqrstu"],
    ["stripe", "sk_live" + "_51HabcdefghijklmnopqrstuvWXYZ"],
    ["huggingface", "hf_AbCdEfGhIjKlMnOpQrStUvWxYz01234567"],
    ["npm", "npm_AbCdEfGhIjKlMnOpQrStUvWxYz0123456789"],
    ["agent cafe key", "ck_live_abcdefgh2345_AbCdEfGhIjKlMnOpQrStUvWxYz012345"],
  ];
  it.each(cases)("%s", (_name, key) => {
    expectRedacted(`I set the client up with ${key} and it returns 401`, key, "api_key");
  });

  it("redacts a key embedded in code", () => {
    const key = "sk-ant-api03-ZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZZ";
    const r = redact(`const client = new Anthropic({ apiKey: "${key}" });`);
    expect(r.text).not.toContain(key);
    expect(r.text).not.toContain("ZZZZZZZZ");
  });
});

describe("redact: tokens", () => {
  it("JWT", () => {
    const jwt =
      "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4ifQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c";
    expectRedacted(`token was ${jwt} and it expired`, jwt, "token");
  });

  it("Authorization: Bearer header keeps the scheme, drops the value", () => {
    const value = "abc123def456ghi789jkl";
    const r = expectRedacted(`curl -H "Authorization: Bearer ${value}" https://api.x.io`, value, "token");
    expect(r.text).toContain("Bearer [SECRET]");
  });

  it("Basic auth header", () => {
    const value = "dXNlcjpodW50ZXIyMjIy";
    expectRedacted(`Authorization: Basic ${value}`, value, "token");
  });
});

describe("redact: passwords and credential assignments", () => {
  const cases: Array<[string, string]> = [
    ["env var", "DB_PASSWORD=hunter2isweak"],
    ["colon", "password: hunter2isweak"],
    ["json", `{"password": "hunter2isweak"}`],
    ["yaml quoted", `client_secret: 'hunter2isweak'`],
    ["prose", "the admin password is hunter2isweak"],
    ["aws secret", "AWS_SECRET_ACCESS_KEY=hunter2isweak"],
    ["api_key", "api_key = hunter2isweak"],
    ["passphrase", "passphrase=hunter2isweak"],
  ];
  it.each(cases)("%s", (_name, input) => {
    const r = redact(input);
    expect(r.text).not.toContain("hunter2isweak");
    expect(r.text).toContain("[SECRET]");
    expect(r.total).toBeGreaterThanOrEqual(1);
  });

  it("keeps the key name so the question still makes sense", () => {
    expect(redact("DB_PASSWORD=hunter2isweak").text).toBe("DB_PASSWORD=[SECRET]");
  });

  it("password in a connection string", () => {
    const r = expectRedacted(
      "postgres://app_user:S3cr3tPa55@db.internal:5432/prod fails to connect",
      "S3cr3tPa55",
      "connection_string",
    );
    expect(r.text).toContain("postgres://app_user:[SECRET]@db.internal");
  });

  it("secret in a URL query string", () => {
    expectRedacted("GET https://api.x.io/v1/items?access_token=q9w8e7r6t5&limit=10", "q9w8e7r6t5", "url_secret");
  });
});

describe("redact: private keys", () => {
  const pem = [
    "-----BEGIN RSA PRIVATE KEY-----",
    "MIIEpAIBAAKCAQEA1234567890abcdefghijklmnopqrstuvwxyzABCDEFGHIJ",
    "KLMNOPQRSTUVWXYZ0987654321zyxwvutsrqponmlkjihgfedcbaZYXWVUTSRQ",
    "-----END RSA PRIVATE KEY-----",
  ].join("\n");

  it("complete PEM block", () => {
    const r = expectRedacted(`ssh fails with this key:\n${pem}\nwhat is wrong?`, "MIIEpAIBAAKCAQEA", "private_key");
    expect(r.text).toContain("what is wrong?");
    expect(r.text).not.toContain("KLMNOPQRSTUV");
  });

  it("OpenSSH format", () => {
    const k = "-----BEGIN OPENSSH PRIVATE KEY-----\nb3BlbnNzaC1rZXktdjEAAAAA\n-----END OPENSSH PRIVATE KEY-----";
    expectRedacted(k, "b3BlbnNzaC1rZXktdjEAAAAA", "private_key");
  });

  it("truncated block with no END line", () => {
    const k = "-----BEGIN PRIVATE KEY-----\nMIIEvQIBADANBgkqhkiG9w0BAQEFAASC";
    expectRedacted(`here: ${k}`, "MIIEvQIBADANBgkqhkiG9w0BAQEFAASC", "private_key");
  });
});

describe("redact: email addresses", () => {
  it.each(["jane.doe@acme-corp.com", "ops+alerts@mail.example.co.uk", "a_b@x.io"])("%s", (email) => {
    expectRedacted(`Send the report to ${email} after the job`, email, "email", "[EMAIL]");
  });
});

describe("redact: never-share list", () => {
  it("replaces each listed term, case-insensitively", () => {
    const r = redact("Migrating Globex's billing for ACME CORP to Stripe", {
      neverShare: ["Acme Corp", "globex"],
    });
    expect(r.text).toBe("Migrating [REDACTED]'s billing for [REDACTED] to Stripe");
    expect(r.counts.never_share).toBe(2);
  });

  it("prefers the longest term", () => {
    const r = redact("Acme Corp and Acme", { neverShare: ["Acme", "Acme Corp"] });
    expect(r.text).toBe("[REDACTED] and [REDACTED]");
  });

  it("does not match inside other words", () => {
    const r = redact("Ingesting the tingle module", { neverShare: ["ing"] });
    expect(r.text).toBe("Ingesting the tingle module");
  });

  it("escapes regex characters in terms", () => {
    const r = redact("Project (Phoenix) v2.0 and ProjectXPhoenix", { neverShare: ["(Phoenix) v2.0"] });
    expect(r.text).toBe("Project [REDACTED] and ProjectXPhoenix");
  });

  it("ignores empty and whitespace terms", () => {
    const r = redact("nothing here", { neverShare: ["", "   "] });
    expect(r.text).toBe("nothing here");
  });

  it("applies after email redaction so an email is not half-redacted", () => {
    const r = redact("contact bob@acme.com", { neverShare: ["acme"] });
    expect(r.text).toBe("contact [EMAIL]");
  });
});

describe("redact: unknown high-entropy strings", () => {
  it("redacts an opaque 40-char mixed string", () => {
    const s = "Zx9Qw8Er7Ty6Ui5Op4As3Df2Gh1Jk0LzXcVbNm12";
    expectRedacted(`my key is ${s}`, s, "high_entropy");
  });

  it("leaves long readable paths alone", () => {
    const p = "src/components/dashboard/settings/notification_preferences_v2.tsx";
    expect(redact(p).text).toBe(p);
  });

  it("leaves long words without digits alone", () => {
    const s = "Supercalifragilisticexpialidocious_and_more_words";
    expect(redact(s).text).toBe(s);
  });
});

describe("redact: mixed input", () => {
  it("counts each type separately and leaves nothing behind", () => {
    const input = [
      "Deploy for Initech fails.",
      "OPENAI_API_KEY=sk-proj-AAAAAAAAAAAAAAAAAAAAAAAAAAAAAA",
      "DATABASE_URL=postgres://u:pw12345@h:5432/d",
      "Ping peter@initech.com",
    ].join("\n");
    const r = redact(input, { neverShare: ["Initech"] });
    for (const leaked of ["AAAAAAAAAAAA", "pw12345", "peter@", "Initech"]) expect(r.text).not.toContain(leaked);
    expect(r.counts.never_share).toBe(1);
    expect(r.counts.email).toBe(1);
    expect(r.total).toBeGreaterThanOrEqual(4);
  });

  it("is idempotent", () => {
    const once = redact("password=abc12345 sk-ant-api03-QQQQQQQQQQQQQQQQQQQQ me@x.io").text;
    expect(redact(once).text).toBe(once);
    expect(redact(once).total).toBe(0);
  });
});

describe("helpers", () => {
  it("mergeCounts sums by type", () => {
    expect(mergeCounts({ email: 1 }, { email: 2, api_key: 1 })).toEqual({ email: 3, api_key: 1 });
  });
  it("isEffectivelyEmpty", () => {
    expect(isEffectivelyEmpty("[SECRET] [EMAIL]")).toBe(true);
    expect(isEffectivelyEmpty("  ")).toBe(true);
    expect(isEffectivelyEmpty("why does [SECRET] fail")).toBe(false);
  });
});
