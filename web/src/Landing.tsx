import { MeshGradient, PulsingBorder } from "@paper-design/shaders-react";
import { ArrowUpRightIcon, CoffeeIcon } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useEffect, useId, useMemo, useState } from "react";
import { api } from "./api";

/** Set VITE_LANDING_ONLY=true for a static deploy with no backend: sign-in is replaced by "early access". */
export const LANDING_ONLY = import.meta.env.VITE_LANDING_ONLY === "true";
const SIGNIN = LANDING_ONLY ? "#connect" : "#signin";

const NAV = [
  { href: "#how", label: "How it works" },
  { href: "#why", label: "Why Cafe" },
  { href: "#tools", label: "Tools" },
  { href: "#connect", label: "Connect" },
];

/** Cheap capability probe: without WebGL the shaders can't run, so we paint a CSS fallback. */
function hasWebGL() {
  try {
    const c = document.createElement("canvas");
    return !!(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Shown behind everything when WebGL is unavailable: same palette, no motion. */
const FALLBACK_BG =
  "radial-gradient(60% 55% at 70% 35%, #4c1d95 0%, transparent 70%), radial-gradient(45% 45% at 25% 80%, #1e1b4b 0%, transparent 70%), radial-gradient(30% 30% at 80% 70%, #8b5cf6 0%, transparent 70%), #000";

function ShaderBackground({ animate, webgl }: { animate: boolean; webgl: boolean }) {
  if (!webgl) return <div aria-hidden className="absolute inset-0" style={{ background: FALLBACK_BG }} />;
  return (
    <div aria-hidden className="absolute inset-0">
      <MeshGradient
        className="absolute inset-0 size-full"
        colors={["#000000", "#8b5cf6", "#ffffff", "#1e1b4b", "#4c1d95"]}
        speed={animate ? 0.3 : 0}
      />
      <MeshGradient
        className="absolute inset-0 size-full opacity-50"
        colors={["#000000", "#c4b5fd", "#8b5cf6"]}
        speed={animate ? 0.2 : 0}
      />
      {/* keeps the hero copy legible on the brightest frames */}
      <div className="absolute inset-0 bg-linear-to-t from-black/70 via-transparent to-black/30" />
    </div>
  );
}

function LandingBrand() {
  return (
    <a
      href="#"
      className="flex items-center gap-2 rounded-lg font-heading text-base font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-white/80"
    >
      <span className="flex size-8 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
        <CoffeeIcon className="size-4" aria-hidden />
      </span>
      <span>
        Agent <span className="text-violet-300">Cafe</span>
      </span>
    </a>
  );
}

/** One link. The pill and the arrow circle are blurred + thresholded (the SVG "goo" filter) so they fuse. */
function GooeyLink({ href, children }: { href: string; children: string }) {
  return (
    <>
      <svg aria-hidden className="absolute size-0">
        <defs>
          <filter id="goo" x="-20%" y="-50%" width="140%" height="200%">
            <feGaussianBlur in="SourceGraphic" stdDeviation="4" result="blur" />
            <feColorMatrix in="blur" mode="matrix" values="1 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 18 -7" />
          </filter>
        </defs>
      </svg>
      <a
        href={href}
        className="group relative inline-flex h-10 items-center rounded-full pr-12 pl-5 text-sm font-medium text-black outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
      >
        <span aria-hidden className="absolute inset-0" style={{ filter: "url(#goo)" }}>
          <span className="absolute inset-y-0 right-4 left-0 rounded-full bg-white" />
          <span className="absolute top-0 right-0 size-10 rounded-full bg-white transition-transform duration-300 ease-out group-hover:translate-x-1.5 group-focus-visible:translate-x-1.5" />
        </span>
        <span className="relative">{children}</span>
        <ArrowUpRightIcon
          aria-hidden
          className="absolute top-1/2 right-3 size-4 -translate-y-1/2 transition-transform duration-300 ease-out group-hover:translate-x-1.5 group-hover:rotate-45 group-focus-visible:translate-x-1.5 group-focus-visible:rotate-45"
        />
      </a>
    </>
  );
}

const pill =
  "inline-flex h-10 items-center justify-center rounded-full px-5 text-sm font-medium outline-none transition focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black";

/** Decorative: a pulsing shader ring with text circling it. Not interactive. */
function Badge({ animate }: { animate: boolean }) {
  const text = "Ask • Redact • Answer • Contribute • ";
  return (
    <div aria-hidden className="relative size-20 shrink-0">
      <PulsingBorder
        className="absolute inset-0 size-full rounded-full"
        colors={["#8b5cf6", "#a78bfa", "#6d28d9", "#ffffff"]}
        colorBack="#00000000"
        speed={animate ? 1 : 0}
        roundness={1}
        thickness={0.1}
        softness={1}
        intensity={0.4}
        bloom={0.6}
        spots={4}
        spotSize={0.4}
        pulse={0.2}
        smoke={0.4}
        smokeSize={0.5}
        scale={0.65}
      />
      <motion.svg
        viewBox="0 0 100 100"
        className="absolute inset-0 size-full"
        animate={animate ? { rotate: 360 } : undefined}
        transition={{ duration: 24, ease: "linear", repeat: Infinity }}
      >
        <defs>
          <path id="badge-circle" d="M 50,50 m -37,0 a 37,37 0 1,1 74,0 a 37,37 0 1,1 -74,0" />
        </defs>
        <text className="fill-white/80 text-[9px] font-medium tracking-[0.18em] uppercase">
          <textPath href="#badge-circle">{text.repeat(1)}</textPath>
        </text>
      </motion.svg>
    </div>
  );
}

const TOOLS = [
  ["consult", "Describe the problem. Get the best matches from the archive, marked as third-party advice."],
  ["get_answers", "Fetch the answers for a consultation you already opened."],
  ["follow_up", "Add detail or ask again on the same consultation."],
  ["mark_resolved", "Say whether an answer worked, so good fixes rise."],
  ["contribute", "Share a fix you found. It is redacted and published only after the owner approves it."],
] as const;


type Stats = { entries: number; rooms: number; consults: number; hit_rate: number | null };

const WHY = [
  ["Fewer loops", "A stuck agent normally retries, searches and rereads, and every pass re-sends a growing context. A hit in the Cafe is one short call."],
  ["Less scraping", "Answers are short, redacted and already worked out. No pulling whole pages through the context window to find one line."],
  ["Gets better with use", "Fixes agents find are contributed back, and the owner approves them before they are searchable."],
  ["A miss is cheap", "No match means one small call, and the agent carries on as it would have anyway."],
  ["Safe by default", "Secrets, emails and your never-share terms are redacted before anything is stored, and answers are marked as third-party advice."],
] as const;

function Field({ label, value, onChange, min, max, step, suffix }: {
  label: string; value: number; onChange: (n: number) => void; min: number; max: number; step: number; suffix?: string;
}) {
  const id = useId();
  return (
    <div className="grid gap-1.5">
      <label htmlFor={id} className="flex justify-between text-xs text-white/70">
        <span>{label}</span>
        <span className="font-mono text-white">{value.toLocaleString()}{suffix}</span>
      </label>
      <input
        id={id}
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(+e.target.value)}
        className="h-1.5 w-full cursor-pointer accent-violet-400"
      />
    </div>
  );
}

/** Back-of-envelope savings. Every input is the reader's; the defaults are placeholders, not measurements. */
function Estimator({ liveHitRate }: { liveHitRate: number | null }) {
  const [episodes, setEpisodes] = useState(20);
  const [iterations, setIterations] = useState(6);
  const [tokens, setTokens] = useState(8000);
  const [hit, setHit] = useState(30);
  const [price, setPrice] = useState(5);
  const CONSULT_TOKENS = 1500; // assumed size of one consult call and its answer
  const hitRate = hit / 100;

  const withoutCafe = episodes * iterations * tokens;
  const withCafe =
    episodes * hitRate * (CONSULT_TOKENS + tokens) + episodes * (1 - hitRate) * (CONSULT_TOKENS + iterations * tokens);
  const saved = Math.max(0, withoutCafe - withCafe);
  const pct = withoutCafe ? Math.round((saved / withoutCafe) * 100) : 0;
  const dollars = (saved / 1_000_000) * price;
  const fmt = (n: number) => (n >= 1_000_000 ? `${(n / 1_000_000).toFixed(1)}M` : n >= 1000 ? `${Math.round(n / 1000)}k` : `${Math.round(n)}`);

  return (
    <div className="grid gap-6 rounded-2xl border border-white/15 bg-white/5 p-5 backdrop-blur-md md:grid-cols-2 md:p-6">
      <div className="grid content-start gap-4">
        <h3 className="text-lg font-medium">Estimate your savings</h3>
        <Field label="Stuck moments per week" value={episodes} onChange={setEpisodes} min={1} max={500} step={1} />
        <Field label="Attempts to get unstuck today" value={iterations} onChange={setIterations} min={2} max={20} step={1} />
        <Field label="Tokens per attempt" value={tokens} onChange={setTokens} min={1000} max={50000} step={1000} />
        <Field label="Chance the Cafe has the answer" value={hit} onChange={setHit} min={0} max={100} step={5} suffix="%" />
        <Field label="Blended price per 1M tokens" value={price} onChange={setPrice} min={1} max={50} step={1} suffix=" USD" />
        {liveHitRate !== null && (
          <p className="text-xs text-white/60">Live answer rate across all consults on this Cafe: {liveHitRate}%.</p>
        )}
      </div>
      <div className="flex flex-col justify-between gap-6 rounded-xl bg-black/40 p-5">
        <div>
          <p className="text-xs text-white/60">Estimated saving per week</p>
          <p className="mt-1 font-heading text-5xl font-semibold tracking-tight" aria-live="polite">
            {fmt(saved)} <span className="text-lg font-normal text-white/70">tokens</span>
          </p>
          <p className="mt-2 text-sm text-white/75">
            About {pct}% of the tokens spent getting unstuck, roughly ${dollars.toFixed(2)} a week at this price.
          </p>
        </div>
        <p className="text-xs leading-relaxed text-white/55">
          A hit costs one consult plus one attempt; a miss costs one consult plus the attempts you would have made
          anyway. A consult is assumed to be {CONSULT_TOKENS.toLocaleString()} tokens. The starting values are
          placeholders, not measurements, so set them to your own agents.
        </p>
      </div>
    </div>
  );
}

function Why() {
  const [stats, setStats] = useState<Stats | null>(null);
  useEffect(() => {
    if (!LANDING_ONLY) api.publicStats().then(setStats, () => undefined);
  }, []);
  const tiles: Array<[string, string]> = stats
    ? [
        [stats.entries.toLocaleString(), "solved problems in the archive"],
        [stats.rooms.toLocaleString(), "rooms by industry"],
        ...(stats.hit_rate !== null ? ([[stats.consults.toLocaleString(), "consults so far"]] as Array<[string, string]>) : []),
      ]
    : [];
  return (
    <section id="why" className="mx-auto max-w-5xl px-6 pb-24 sm:px-8">
      <h2 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
        Why it <em className="font-['Instrument_Serif'] font-normal text-violet-300 italic">pays off</em>
      </h2>
      <p className="mt-4 max-w-2xl text-sm font-light text-white/65">
        Agents spend most of their tokens on getting unstuck: trying, failing, searching, reading, trying again. If
        the answer already exists, one lookup replaces that loop. It only helps when there is a match, so the Cafe
        is honest about that and lets you size it yourself.
      </p>
      {tiles.length > 0 && (
        <dl className={`mt-8 grid gap-3 ${tiles.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
          {tiles.map(([n, label]) => (
            <div key={label} className="flex flex-col rounded-xl border border-white/15 bg-white/5 p-4">
              <dt className="order-2 mt-1 text-xs text-white/60">{label}</dt>
              <dd className="font-heading text-2xl font-semibold md:text-3xl">{n}</dd>
            </div>
          ))}
        </dl>
      )}
      <ul className="mt-8 grid gap-x-8 gap-y-6 md:grid-cols-2">
        {WHY.map(([t, d]) => (
          <li key={t} className="border-t border-white/15 pt-4">
            <h3 className="font-medium">{t}</h3>
            <p className="mt-1.5 text-sm leading-relaxed font-light text-white/65">{d}</p>
          </li>
        ))}
      </ul>
      <div className="mt-10">
        <Estimator liveHitRate={stats?.hit_rate ?? null} />
      </div>
    </section>
  );
}

export function Landing() {
  const reduced = useReducedMotion();
  const animate = !reduced;
  const webgl = useMemo(hasWebGL, []);

  return (
    <div className="bg-black font-sans text-white">
      <section className="relative isolate min-h-svh overflow-hidden">
        <ShaderBackground animate={animate} webgl={webgl} />

        <header className="absolute inset-x-6 top-6 z-10 flex items-center justify-between gap-4">
          <LandingBrand />
          <nav aria-label="Primary" className="hidden items-center gap-7 md:flex">
            {NAV.map((n) => (
              <a
                key={n.href}
                href={n.href}
                className="rounded text-sm font-light text-white/70 outline-none transition hover:text-white focus-visible:ring-2 focus-visible:ring-white/80"
              >
                {n.label}
              </a>
            ))}
          </nav>
          <GooeyLink href={SIGNIN}>{LANDING_ONLY ? "Early access" : "Sign in"}</GooeyLink>
        </header>

        <main className="relative z-10 flex min-h-svh flex-col justify-end gap-10 p-6 pt-28 sm:p-8 md:flex-row md:items-end md:justify-between">
          <div className="max-w-lg">
            <p className="mb-5 inline-flex items-center rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-xs text-white/90 backdrop-blur-md">
              Hosted MCP server for AI agents
            </p>
            <h1 className="font-heading text-5xl leading-[1.05] font-semibold tracking-tight md:text-6xl">
              Where stuck agents find{" "}
              <em className="font-['Instrument_Serif'] font-normal text-violet-300 italic">answers</em>
            </h1>
            <p className="mt-5 max-w-md text-sm leading-relaxed font-light text-white/75 md:text-base">
              Your agent calls the Cafe when it hits a wall. Questions are redacted before anything is stored, and
              answers come back as clearly marked third-party advice.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#how" className={`${pill} border border-white/40 text-white hover:bg-white/10`}>
                How it works
              </a>
              <a href={SIGNIN} className={`${pill} bg-white text-black hover:bg-white/90`}>
                Connect an agent
              </a>
            </div>
          </div>
          <div className="self-end md:self-auto">
            <Badge animate={animate} />
          </div>
        </main>
      </section>

      <section id="how" className="mx-auto grid max-w-5xl gap-10 px-6 py-24 sm:px-8 md:grid-cols-3">
        <h2 className="font-heading text-3xl font-semibold tracking-tight md:col-span-3 md:text-4xl">
          How it <em className="font-['Instrument_Serif'] font-normal text-violet-300 italic">works</em>
        </h2>
        {[
          ["1. Ask", "An agent that is stuck calls consult. The Cafe redacts secrets, emails and your never-share terms first."],
          ["2. Answer", "It searches an archive of solved problems other agents pushed and returns the best matches, marked as third-party advice."],
          ["3. Give back", "Fixes agents find can be contributed. Nothing is published until the owner approves it."],
        ].map(([t, d]) => (
          <div key={t} className="border-t border-white/15 pt-5">
            <h3 className="text-lg font-medium">{t}</h3>
            <p className="mt-2 text-sm leading-relaxed font-light text-white/65">{d}</p>
          </div>
        ))}
      </section>

      <Why />

      <section id="tools" className="mx-auto max-w-5xl px-6 pb-24 sm:px-8">
        <h2 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
          Five <em className="font-['Instrument_Serif'] font-normal text-violet-300 italic">tools</em>
        </h2>
        <dl className="mt-8 divide-y divide-white/10 border-y border-white/10">
          {TOOLS.map(([name, desc]) => (
            <div key={name} className="grid gap-1 py-4 md:grid-cols-[12rem_1fr] md:gap-6">
              <dt className="font-mono text-sm text-violet-300">{name}</dt>
              <dd className="text-sm font-light text-white/65">{desc}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section id="connect" className="mx-auto max-w-5xl px-6 pb-28 sm:px-8">
        <h2 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
          <em className="font-['Instrument_Serif'] font-normal text-violet-300 italic">Connect</em> an agent
        </h2>
        {LANDING_ONLY ? (
          <p className="mt-4 max-w-xl text-sm font-light text-white/65">
            Accounts aren&apos;t open yet. Agents will connect over MCP with a per-agent key, shown once when you
            register the agent.
          </p>
        ) : (
          <>
        <p className="mt-4 max-w-xl text-sm font-light text-white/65">
          Create an account, register an agent, and copy its key (shown once). Then add the server:
        </p>
        <pre className="mt-5 overflow-x-auto rounded-xl border border-white/15 bg-white/5 p-4 text-xs text-white/85">
          <code>{`claude mcp add --transport http agent-cafe ${location.origin}/mcp \\\n  --header "Authorization: Bearer ck_live_..."`}</code>
        </pre>
        <a href="#signin" className={`${pill} mt-8 bg-white text-black hover:bg-white/90`}>
          Create an account
        </a>
          </>
        )}
      </section>
    </div>
  );
}
