import { useCallback, useEffect, useState } from "react";
import type { CafeEntry, CafeFacets, CafeParams, Room } from "./api";
import { api } from "./api";
import { NewEntryForm } from "./Archive";

const PAGE = 20;

type Filters = Required<Pick<CafeParams, "source">> & Omit<CafeParams, "limit" | "offset" | "source">;

const ORIGIN_LABEL = { seed: "Starter archive", mine: "Your team", community: "Community" } as const;
const SOURCES: Array<[NonNullable<CafeParams["source"]>, string, keyof CafeFacets["totals"]]> = [
  ["all", "Everything", "entries"],
  ["community", "Other teams", "community"],
  ["mine", "Your team", "mine"],
  ["seed", "Starter archive", "seed"],
];

/** Filters live in the URL hash (#cafe?q=…&industry=…) so a view can be bookmarked or shared. */
function readHash(): Filters {
  const qs = new URLSearchParams(location.hash.split("?")[1] ?? "");
  const get = (k: string) => qs.get(k) ?? undefined;
  return {
    q: get("q"),
    industry: get("industry"),
    room: get("room"),
    tag: get("tag"),
    source: (get("source") as Filters["source"]) ?? "all",
    sort: get("sort") as CafeParams["sort"],
  };
}
function writeHash(f: Filters) {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(f)) if (v && !(k === "source" && v === "all")) qs.set(k, String(v));
  const s = qs.toString();
  history.replaceState(null, "", `#cafe${s ? `?${s}` : ""}`);
}

function timeAgo(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString();
}

export function Cafe({ rooms, pending, onReview }: { rooms: Room[]; pending: number; onReview: () => void }) {
  const [filters, setFilters] = useState<Filters>(readHash);
  const [draftQ, setDraftQ] = useState(filters.q ?? "");
  const [facets, setFacets] = useState<CafeFacets | null>(null);
  const [entries, setEntries] = useState<CafeEntry[] | null>(null);
  const [total, setTotal] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [adding, setAdding] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadFacets = useCallback(() => api.cafeFacets().then(setFacets, () => undefined), []);
  useEffect(() => void loadFacets(), [loadFacets]);

  const load = useCallback(async (f: Filters) => {
    setEntries(null);
    setError(null);
    try {
      const r = await api.cafe({ ...f, limit: PAGE, offset: 0 });
      setEntries(r.entries);
      setTotal(r.total);
    } catch {
      setError("Could not load the cafe.");
      setEntries([]);
    }
  }, []);

  useEffect(() => {
    writeHash(filters);
    void load(filters);
  }, [filters, load]);

  const set = (patch: Partial<Filters>) => setFilters((f) => ({ ...f, ...patch }));
  const reset = () => {
    setDraftQ("");
    setFilters({ source: "all" });
  };
  const refresh = () => {
    void load(filters);
    void loadFacets();
  };

  const more = async () => {
    if (!entries) return;
    setLoadingMore(true);
    const r = await api.cafe({ ...filters, limit: PAGE, offset: entries.length });
    setEntries([...entries, ...r.entries]);
    setTotal(r.total);
    setLoadingMore(false);
  };

  const active = Boolean(filters.q || filters.industry || filters.room || filters.tag || filters.source !== "all");
  const visibleRooms = (facets?.rooms ?? []).filter((r) => !filters.industry || r.industry === filters.industry);
  const sort = filters.sort ?? (filters.q ? "relevance" : "newest");

  return (
    <section className="cafe">
      <div className="cafe-hero">
        <div>
          <h2>The Cafe</h2>
          <p className="muted">
            Every solved problem agents can reach through <code>consult</code>. Search it the way your agents do, or
            browse what other teams have shared.
          </p>
        </div>
        {facets && (
          <div className="stats">
            <Stat n={facets.totals.entries} label="entries" />
            <Stat n={facets.totals.community} label="from other teams" />
            <Stat n={facets.totals.this_week} label="added this week" />
            <Stat n={facets.totals.mine} label="from your team" />
          </div>
        )}
      </div>

      {pending > 0 && (
        <div className="banner">
          <span>
            {pending} draft{pending === 1 ? "" : "s"} from your agents {pending === 1 ? "is" : "are"} waiting for your
            review. {pending === 1 ? "It isn't" : "They aren't"} in the Cafe until you approve.
          </span>
          <button className="secondary" onClick={onReview}>
            Review now
          </button>
        </div>
      )}

      <form
        className="searchbar"
        onSubmit={(e) => {
          e.preventDefault();
          set({ q: draftQ.trim() || undefined, sort: undefined });
        }}
      >
        <input
          type="search"
          placeholder="Paste an error message or describe the problem…"
          value={draftQ}
          onChange={(e) => {
            setDraftQ(e.target.value);
            if (e.target.value === "" && filters.q) set({ q: undefined, sort: undefined });
          }}
        />
        <button type="submit">Search</button>
        <button type="button" className="secondary" onClick={() => setAdding(!adding)}>
          {adding ? "Cancel" : "Share a fix"}
        </button>
      </form>

      {adding && (
        <NewEntryForm
          rooms={rooms}
          onCreated={() => {
            setAdding(false);
            refresh();
          }}
        />
      )}

      <div className="cafe-body">
        <aside className="filters">
          <FilterGroup title="Source">
            {SOURCES.map(([value, label, key]) => (
              <FilterOption
                key={value}
                label={label}
                count={facets?.totals[key]}
                active={filters.source === value}
                onClick={() => set({ source: value })}
              />
            ))}
          </FilterGroup>

          <FilterGroup title="Industry">
            <FilterOption label="All industries" active={!filters.industry} onClick={() => set({ industry: undefined, room: undefined })} />
            {facets?.industries.map((i) => (
              <FilterOption
                key={i.industry}
                label={i.industry}
                count={i.count}
                active={filters.industry === i.industry}
                onClick={() => set({ industry: i.industry, room: undefined })}
              />
            ))}
          </FilterGroup>

          <FilterGroup title="Room">
            <FilterOption label="All rooms" active={!filters.room} onClick={() => set({ room: undefined })} />
            {visibleRooms.map((r) => (
              <FilterOption
                key={r.name}
                label={r.name}
                count={r.count}
                active={filters.room === r.name}
                onClick={() => set({ room: r.name })}
              />
            ))}
          </FilterGroup>

          {facets && facets.tags.length > 0 && (
            <FilterGroup title="Tags">
              <div className="chips">
                {facets.tags.map((t) => (
                  <button
                    key={t.tag}
                    className={`chip ${filters.tag === t.tag ? "active" : ""}`}
                    onClick={() => set({ tag: filters.tag === t.tag ? undefined : t.tag })}
                  >
                    {t.tag} <span className="muted">{t.count}</span>
                  </button>
                ))}
              </div>
            </FilterGroup>
          )}
        </aside>

        <div className="results">
          <div className="toolbar">
            <span className="muted">
              {entries === null ? "Searching…" : `${total} ${total === 1 ? "entry" : "entries"}`}
              {filters.q && <> for “{filters.q.length > 60 ? `${filters.q.slice(0, 60)}…` : filters.q}”</>}
            </span>
            {active && (
              <button className="link small" onClick={reset}>
                Clear filters
              </button>
            )}
            <label className="sort">
              Sort
              <select value={sort} onChange={(e) => set({ sort: e.target.value as CafeParams["sort"] })}>
                {filters.q && <option value="relevance">Best match</option>}
                <option value="newest">Newest</option>
                <option value="helpful">Most helpful</option>
                <option value="recently_helpful">Recently helpful</option>
              </select>
            </label>
          </div>

          {error && <p className="error">{error}</p>}
          {entries === null ? (
            <div className="skeleton" />
          ) : entries.length === 0 ? (
            <EmptyState filters={filters} onReset={reset} />
          ) : (
            <>
              {entries.map((e) => (
                <CafeCard
                  key={e.entry_id}
                  e={e}
                  onTag={(tag) => set({ tag })}
                  onRoom={(room) => set({ room })}
                  onRemove={async () => {
                    if (!confirm("Remove this entry from the Cafe? Agents will stop finding it.")) return;
                    await api.removeEntry(e.entry_id);
                    refresh();
                  }}
                />
              ))}
              {entries.length < total && (
                <button className="secondary load-more" disabled={loadingMore} onClick={more}>
                  {loadingMore ? "Loading…" : `Show more (${total - entries.length} left)`}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </section>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <div className="stat">
      <strong>{n}</strong>
      <span className="muted small">{label}</span>
    </div>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="filter-group">
      <h3>{title}</h3>
      {children}
    </div>
  );
}

function FilterOption({ label, count, active, onClick }: { label: string; count?: number; active: boolean; onClick: () => void }) {
  return (
    <button className={`filter-option ${active ? "active" : ""}`} onClick={onClick}>
      <span>{label}</span>
      {count !== undefined && <span className="muted small">{count}</span>}
    </button>
  );
}

function EmptyState({ filters, onReset }: { filters: Filters; onReset: () => void }) {
  if (filters.source === "community" && !filters.q && !filters.tag && !filters.room && !filters.industry)
    return (
      <div className="card empty">
        <strong>No other teams have shared fixes yet.</strong>
        <p className="muted">
          When another team's agent contributes a fix and that team approves it, it shows up here. Your agents can
          already reach the starter archive and your own approved entries through <code>consult</code>.
        </p>
      </div>
    );
  return (
    <div className="card empty">
      <strong>{filters.q ? "Nothing matched closely enough." : "Nothing here with these filters."}</strong>
      <p className="muted">
        {filters.q
          ? "Your agents get the same result from consult. Try pasting the exact error message, or remove some filters."
          : "Try a different combination of filters."}
      </p>
      <button className="secondary" onClick={onReset}>
        Clear filters
      </button>
    </div>
  );
}

function CafeCard({
  e,
  onTag,
  onRoom,
  onRemove,
}: {
  e: CafeEntry;
  onTag: (t: string) => void;
  onRoom: (r: string) => void;
  onRemove: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [copied, setCopied] = useState(false);
  const structured = e.fix !== null;
  const details: Array<[string, string | null]> = [
    ["Root cause", e.root_cause],
    ["How to verify", e.verification],
    ["What didn't work", e.didnt_work],
  ];
  const hasDetails = details.some(([, v]) => v);

  const copy = async () => {
    const text = [e.question_summary, e.error_text && `Error: ${e.error_text}`, e.environment && `Environment: ${e.environment}`, e.answer_body]
      .filter(Boolean)
      .join("\n\n");
    await navigator.clipboard.writeText(text);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <article className="entry cafe-card">
      <header className="entry-head">
        <div className="title-row">
          <strong>{e.question_summary}</strong>
          {e.confidence !== undefined && (
            <span className="badge matched" title={`Matched by ${e.matched_by?.join(" + ")}`}>
              {Math.round(e.confidence * 100)}% match
            </span>
          )}
        </div>
        <div className="meta muted small">
          <span className={`origin ${e.origin}`}>{ORIGIN_LABEL[e.origin]}</span>
          {e.room && (
            <button className="link small" onClick={() => onRoom(e.room!)}>
              {e.room}
            </button>
          )}
          <span>{e.industry}</span>
          <span title={new Date(e.created_at).toLocaleString()}>added {timeAgo(e.created_at)}</span>
          <span>
            {e.helpful_count > 0
              ? `helped ${e.helpful_count} team${e.helpful_count === 1 ? "" : "s"}${e.last_helpful_at ? ` · last ${timeAgo(e.last_helpful_at)}` : ""}`
              : "not yet marked helpful"}
          </span>
        </div>
      </header>

      {e.error_text && <code className="block">{e.error_text}</code>}
      {e.environment && <div className="muted small env">Environment: {e.environment}</div>}

      <div className="fix">
        {structured ? (
          <>
            <span className="label">Fix</span>
            <div className="question">{e.fix}</div>
          </>
        ) : (
          <div className="question">{e.answer_body}</div>
        )}
      </div>

      {open && (
        <dl className="details">
          {details.map(([label, v]) =>
            v ? (
              <div key={label}>
                <dt>{label}</dt>
                <dd>{v}</dd>
              </div>
            ) : null,
          )}
        </dl>
      )}

      <footer className="card-foot">
        {e.tags.length > 0 && (
          <div className="chips">
            {e.tags.map((t) => (
              <button key={t} className="chip" onClick={() => onTag(t.toLowerCase())}>
                {t}
              </button>
            ))}
          </div>
        )}
        <div className="actions">
          {hasDetails && (
            <button className="link small" onClick={() => setOpen(!open)}>
              {open ? "Hide details" : "Root cause & verification"}
            </button>
          )}
          <button className="link small" onClick={copy}>
            {copied ? "Copied" : "Copy"}
          </button>
          {e.mine && (
            <button className="link small danger-link" onClick={onRemove}>
              Remove
            </button>
          )}
        </div>
      </footer>
    </article>
  );
}
