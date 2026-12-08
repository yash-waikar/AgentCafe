/**
 * Redaction: runs on every string an agent sends, before storage, embedding or logging.
 *
 * Pure function. Biased toward over-redaction: a false positive costs a little search
 * quality, a false negative leaks someone's secret.
 */

export const PLACEHOLDER = {
  secret: "[SECRET]",
  email: "[EMAIL]",
  redacted: "[REDACTED]",
} as const;

export type RedactionType =
  | "private_key"
  | "connection_string"
  | "api_key"
  | "token"
  | "password"
  | "url_secret"
  | "email"
  | "never_share"
  | "high_entropy";

export type RedactionCounts = Partial<Record<RedactionType, number>>;

export interface RedactResult {
  text: string;
  counts: RedactionCounts;
  total: number;
}

export interface RedactOptions {
  /** Owner-supplied terms (client names, project codenames...). Matched case-insensitively. */
  neverShare?: readonly string[];
}

interface Rule {
  type: RedactionType;
  pattern: RegExp;
  replace: (match: string, ...groups: string[]) => string;
}

const S = PLACEHOLDER.secret;
const PLACEHOLDER_RE = /^\[(?:SECRET|EMAIL|REDACTED)\]/;

/** Known credential formats with recognisable prefixes. */
const KNOWN_KEY_PATTERNS = [
  /sk-ant-[A-Za-z0-9_-]{10,}/, // Anthropic
  /sk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9_-]{20,}/, // OpenAI
  /nvapi-[A-Za-z0-9_-]{10,}/, // NVIDIA
  /gh[pousr]_[A-Za-z0-9]{20,}/, // GitHub tokens
  /github_pat_[A-Za-z0-9_]{20,}/,
  /glpat-[A-Za-z0-9_-]{20,}/, // GitLab
  /xox[abposr]-[A-Za-z0-9-]{10,}/, // Slack
  /(?:A3T[A-Z0-9]|AKIA|ASIA|AGPA|AIDA|AROA|ANPA|ANVA|AIPA)[A-Z0-9]{16}/, // AWS access key id
  /AIza[0-9A-Za-z_-]{35}/, // Google API key
  /ya29\.[0-9A-Za-z_-]{20,}/, // Google OAuth access token
  /(?:sk|rk|pk)_(?:live|test)_[A-Za-z0-9]{10,}/, // Stripe
  /whsec_[A-Za-z0-9]{20,}/, // webhook secrets
  /npm_[A-Za-z0-9]{30,}/, // npm
  /hf_[A-Za-z0-9]{30,}/, // Hugging Face
  /SG\.[A-Za-z0-9_-]{16,}\.[A-Za-z0-9_-]{16,}/, // SendGrid
  /ck_live_[A-Za-z0-9]+_[A-Za-z0-9]+/, // Agent Cafe's own keys
];

/** key = value / key: value where the key name says it is a credential. */
const SECRET_KEY_NAME =
  "[A-Za-z0-9_.-]*(?:password|passwd|passphrase|pwd|secret|token|api[_-]?key|apikey|access[_-]?key|private[_-]?key|client[_-]?secret|credentials?|auth)[A-Za-z0-9_.-]*";

const RULES: Rule[] = [
  {
    type: "private_key",
    // Complete PEM block, or a truncated one running to end of text.
    pattern:
      /-----BEGIN [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----[\s\S]*?(?:-----END [A-Z0-9 ]*PRIVATE KEY(?: BLOCK)?-----|$)/g,
    replace: () => S,
  },
  {
    type: "connection_string",
    // scheme://user:password@host -> keep scheme and user, drop password
    pattern: /\b([a-z][a-z0-9+.-]*:\/\/)([^\s:/@]+):([^\s@/]+)@/gi,
    replace: (_m, scheme, user) => `${scheme}${user}:${S}@`,
  },
  {
    type: "token",
    pattern: /\beyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]{5,}/g, // JWT
    replace: () => S,
  },
  {
    type: "api_key",
    pattern: new RegExp(`(?<![A-Za-z0-9])(?:${KNOWN_KEY_PATTERNS.map((r) => r.source).join("|")})`, "g"),
    replace: () => S,
  },
  {
    type: "token",
    pattern: /\b(Bearer|Basic|Token)\s+(?!\[)[A-Za-z0-9\-._~+/]{8,}=*/g,
    replace: (_m, scheme) => `${scheme} ${S}`,
  },
  {
    type: "url_secret",
    pattern:
      /([?&](?:token|access_token|refresh_token|id_token|api_key|apikey|key|secret|sig|signature|password|pwd|auth|code)=)([^&\s#]+)/gi,
    replace: (_m, prefix, value) => (PLACEHOLDER_RE.test(value) ? `${prefix}${value}` : `${prefix}${S}`),
  },
  {
    type: "password",
    // KEY=value, key: "value", "key": "value", password is hunter2
    pattern: new RegExp(
      `(["']?\\b${SECRET_KEY_NAME}["']?)(\\s*[:=]\\s*|\\s+is\\s+)(?!(?:Bearer|Basic|Token)\\b)(\\[(?:SECRET|EMAIL|REDACTED)\\]|"[^"\\n]*"|'[^'\\n]*'|[^\\s,;}\\]]+)`,
      "gi",
    ),
    replace: (m, key, sep, value) => {
      const inner = value.replace(/^["']|["']$/g, "");
      if (inner === "" || PLACEHOLDER_RE.test(inner)) return m;
      const q = /^["']/.test(value) ? value[0] : "";
      return `${key}${sep}${q}${S}${q}`;
    },
  },
  {
    type: "email",
    pattern: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,
    replace: () => PLACEHOLDER.email,
  },
];

/** Long opaque strings with letters and digits mixed: likely keys we have no rule for. */
const HIGH_ENTROPY = /(?<![A-Za-z0-9_\-+/])[A-Za-z0-9_\-+/]{32,}={0,2}(?![A-Za-z0-9_\-+/])/g;

function looksHighEntropy(s: string): boolean {
  if (!/[0-9]/.test(s) || !/[A-Za-z]/.test(s)) return false;
  // Paths and identifiers made of short readable words ("src/components/...") are not keys.
  const segments = s.split(/[/_-]/).filter(Boolean);
  const longest = Math.max(...segments.map((x) => x.length));
  return longest >= 20 || (segments.length <= 3 && s.length >= 32);
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function redact(input: string, options: RedactOptions = {}): RedactResult {
  let text = input;
  const counts: RedactionCounts = {};
  const bump = (type: RedactionType) => {
    counts[type] = (counts[type] ?? 0) + 1;
  };

  for (const rule of RULES) {
    text = text.replace(rule.pattern, (...args) => {
      const match = args[0] as string;
      const groups = args.slice(1, -2) as string[];
      const out = rule.replace(match, ...groups);
      if (out !== match) bump(rule.type);
      return out;
    });
  }

  // Never-share terms: longest first so "Acme Corp" wins over "Acme".
  const terms = [...new Set((options.neverShare ?? []).map((t) => t.trim()).filter((t) => t.length > 0))].sort(
    (a, b) => b.length - a.length,
  );
  for (const term of terms) {
    const re = new RegExp(`(?<![A-Za-z0-9])${escapeRegExp(term)}(?![A-Za-z0-9])`, "gi");
    text = text.replace(re, () => {
      bump("never_share");
      return PLACEHOLDER.redacted;
    });
  }

  text = text.replace(HIGH_ENTROPY, (m) => {
    if (!looksHighEntropy(m)) return m;
    bump("high_entropy");
    return S;
  });

  const total = Object.values(counts).reduce((a, b) => a + (b ?? 0), 0);
  return { text, counts, total };
}

/** Merge counts from several redact() calls (e.g. problem + context). */
export function mergeCounts(...all: RedactionCounts[]): RedactionCounts {
  const out: RedactionCounts = {};
  for (const c of all)
    for (const [k, v] of Object.entries(c)) out[k as RedactionType] = (out[k as RedactionType] ?? 0) + (v ?? 0);
  return out;
}

/** True when nothing meaningful is left once placeholders are removed. */
export function isEffectivelyEmpty(redacted: string): boolean {
  const stripped = redacted.replace(/\[(?:SECRET|EMAIL|REDACTED)\]/g, " ");
  return (stripped.match(/[A-Za-z0-9]/g) ?? []).length < 3;
}
