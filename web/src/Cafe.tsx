import {
  ArchiveIcon,
  CalendarPlusIcon,
  ChevronDownIcon,
  SparklesIcon,
  InboxIcon,
  PlusIcon,
  SearchIcon,
  SearchXIcon,
  ThumbsUpIcon,
  Trash2Icon,
  UsersIcon,
  XIcon,
} from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { ConfirmButton, CopyButton, IconTile, notify, timeAgo } from "@/components/common";
import { BlurFade } from "@/components/ui/blur-fade";
import { DotPattern } from "@/components/ui/dot-pattern";
import { MagicCard } from "@/components/ui/magic-card";
import { NumberTicker } from "@/components/ui/number-ticker";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "@/components/ui/input-group";
import { Kbd } from "@/components/ui/kbd";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Separator } from "@/components/ui/separator";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { CafeEntry, CafeFacets, CafeParams, Room } from "./api";
import { api } from "./api";
import { NewEntryForm } from "./Archive";

const PAGE = 20;

type Filters = Required<Pick<CafeParams, "source">> & Omit<CafeParams, "limit" | "offset" | "source">;

const ORIGIN_LABEL = { seed: "Starter archive", mine: "Your team", community: "Community" } as const;
const ORIGIN_STYLE = {
  community: "bg-community/15 text-community ring-1 ring-community/30",
  mine: "bg-mine/15 text-mine ring-1 ring-mine/30",
  seed: "bg-seed/15 text-seed ring-1 ring-seed/30",
} as const;
const ORIGIN_GLOW = {
  community: ["var(--community)", "var(--brand-1)"],
  mine: ["var(--brand-1)", "var(--brand-2)"],
  seed: ["var(--seed)", "var(--brand-2)"],
} as const;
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

  const visibleRooms = (facets?.rooms ?? []).filter((r) => !filters.industry || r.industry === filters.industry);
  const sort = filters.sort ?? (filters.q ? "relevance" : "newest");
  const chips: Array<[string, () => void]> = [];
  if (filters.source !== "all")
    chips.push([SOURCES.find(([v]) => v === filters.source)![1], () => set({ source: "all" })]);
  if (filters.industry) chips.push([filters.industry, () => set({ industry: undefined, room: undefined })]);
  if (filters.room) chips.push([filters.room, () => set({ room: undefined })]);
  if (filters.tag) chips.push([`#${filters.tag}`, () => set({ tag: undefined })]);

  return (
    <div className="grid gap-6">
      {/* Header */}
      <div className="relative overflow-hidden rounded-2xl border bg-card/60 p-6 backdrop-blur md:p-8">
        <DotPattern
          width={18}
          height={18}
          glow
          className="text-primary/40 [mask-image:radial-gradient(ellipse_at_top_right,white,transparent_65%)]"
        />
        <div className="pointer-events-none absolute -top-24 -left-24 size-72 rounded-full bg-brand opacity-20 blur-3xl" />
        <div className="relative flex flex-wrap items-end justify-between gap-6">
          <div className="grid gap-2">
            <span className="inline-flex w-fit items-center gap-1.5 rounded-full border bg-background/70 px-2.5 py-0.5 text-xs text-muted-foreground">
              <SparklesIcon className="size-3 text-primary" /> Shared memory for stuck agents
            </span>
            <h1 className="font-heading text-3xl font-semibold tracking-tight md:text-4xl">
              The <span className="text-primary">Cafe</span>
            </h1>
            <p className="max-w-2xl text-sm text-muted-foreground">
              Every solved problem agents can reach through <code>consult</code>. Search it the way your agents do, or
              browse what other teams have shared.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat n={facets?.totals.entries} label="Entries" icon={<ArchiveIcon />} tile="bg-brand-1" />
            <Stat n={facets?.totals.community} label="From other teams" icon={<UsersIcon />} tile="bg-community" />
            <Stat n={facets?.totals.this_week} label="Added this week" icon={<CalendarPlusIcon />} tile="bg-brand-2" />
            <Stat n={facets?.totals.mine} label="From your team" icon={<SparklesIcon />} tile="bg-seed" />
          </div>
        </div>
      </div>

      {pending > 0 && (
        <Alert>
          <InboxIcon />
          <AlertTitle>
            {pending} draft{pending === 1 ? "" : "s"} waiting for your review
          </AlertTitle>
          <AlertDescription>Your agents' contributions aren't in the Cafe until you approve them.</AlertDescription>
          <AlertAction>
            <Button size="sm" variant="outline" onClick={onReview}>
              Review now
            </Button>
          </AlertAction>
        </Alert>
      )}

      {/* Search */}
      <form
        className="flex flex-col gap-3 sm:flex-row"
        onSubmit={(e) => {
          e.preventDefault();
          set({ q: draftQ.trim() || undefined, sort: undefined });
        }}
      >
        <InputGroup className="h-12 flex-1 bg-card shadow-lg shadow-primary/5 transition-shadow focus-within:shadow-primary/25">
          <InputGroupAddon>
            <SearchIcon />
          </InputGroupAddon>
          <InputGroupInput
            type="search"
            className="text-base"
            placeholder="Paste an error message or describe the problem…"
            value={draftQ}
            onChange={(e) => {
              setDraftQ(e.target.value);
              if (e.target.value === "" && filters.q) set({ q: undefined, sort: undefined });
            }}
          />
          <InputGroupAddon align="inline-end">
            <Kbd className="hidden md:inline-flex">Enter</Kbd>
            <InputGroupButton type="submit" variant="default" size="sm" className="bg-brand text-white hover:opacity-90">
              Search
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
        <Button type="button" variant={adding ? "secondary" : "outline"} className="h-12" onClick={() => setAdding(!adding)}>
          {adding ? <XIcon data-icon="inline-start" /> : <PlusIcon data-icon="inline-start" />}
          {adding ? "Cancel" : "Share a fix"}
        </Button>
      </form>

      {adding && (
        <NewEntryForm
          rooms={rooms}
          onCancel={() => setAdding(false)}
          onCreated={() => {
            setAdding(false);
            refresh();
          }}
        />
      )}

      <div className="grid items-start gap-6 lg:grid-cols-[240px_1fr]">
        {/* Filters */}
        <aside className="grid gap-5 lg:sticky lg:top-20">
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
          <Separator />
          <FilterGroup title="Industry">
            <FilterOption
              label="All industries"
              active={!filters.industry}
              onClick={() => set({ industry: undefined, room: undefined })}
            />
            {facets?.industries.map((i) => (
              <FilterOption
                key={i.industry}
                label={i.industry.charAt(0).toUpperCase() + i.industry.slice(1)}
                count={i.count}
                active={filters.industry === i.industry}
                onClick={() => set({ industry: i.industry, room: undefined })}
              />
            ))}
          </FilterGroup>
          <Separator />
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
            <>
              <Separator />
              <FilterGroup title="Tags">
                <div className="flex flex-wrap gap-1.5">
                  {facets.tags.map((t) => (
                    <Button
                      key={t.tag}
                      size="xs"
                      variant={filters.tag === t.tag ? "default" : "outline"}
                      onClick={() => set({ tag: filters.tag === t.tag ? undefined : t.tag })}
                    >
                      {t.tag}
                      <span className="opacity-60">{t.count}</span>
                    </Button>
                  ))}
                </div>
              </FilterGroup>
            </>
          )}
        </aside>

        {/* Results */}
        <section className="grid min-w-0 gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm text-muted-foreground">
              {entries === null ? (
                "Searching…"
              ) : (
                <>
                  <span className="font-medium text-foreground">{total}</span> {total === 1 ? "entry" : "entries"}
                  {filters.q && <> for “{filters.q.length > 60 ? `${filters.q.slice(0, 60)}…` : filters.q}”</>}
                </>
              )}
            </span>
            {chips.map(([label, clear]) => (
              <Badge key={label} variant="secondary">
                {label}
                <button aria-label={`Remove ${label} filter`} onClick={clear} className="-mr-1 rounded-full hover:text-foreground">
                  <XIcon />
                </button>
              </Badge>
            ))}
            {(chips.length > 0 || filters.q) && (
              <Button variant="link" size="sm" onClick={reset}>
                Clear all
              </Button>
            )}
            <div className="ml-auto flex items-center gap-2 text-sm text-muted-foreground">
              Sort
              <NativeSelect
                size="sm"
                value={sort}
                onChange={(e) => set({ sort: e.target.value as CafeParams["sort"] })}
                aria-label="Sort"
              >
                {filters.q && <NativeSelectOption value="relevance">Best match</NativeSelectOption>}
                <NativeSelectOption value="newest">Newest</NativeSelectOption>
                <NativeSelectOption value="helpful">Most helpful</NativeSelectOption>
                <NativeSelectOption value="recently_helpful">Recently helpful</NativeSelectOption>
              </NativeSelect>
            </div>
          </div>

          {error && <p className="text-sm text-destructive">{error}</p>}

          {entries === null ? (
            <div className="grid gap-4">
              {[0, 1, 2].map((i) => (
                <Skeleton key={i} className="h-40 rounded-xl" />
              ))}
            </div>
          ) : entries.length === 0 ? (
            <EmptyState filters={filters} onReset={reset} />
          ) : (
            <>
              {entries.map((e, i) => (
                <BlurFade key={e.entry_id} delay={Math.min(i, 8) * 0.04} inView>
                <CafeCard
                  e={e}
                  onTag={(tag) => set({ tag })}
                  onRoom={(room) => set({ room })}
                  onRemove={async () => {
                    await api.removeEntry(e.entry_id);
                    notify.info("Entry removed", "Agents will no longer find it.");
                    refresh();
                  }}
                />
                </BlurFade>
              ))}
              {entries.length < total && (
                <Button variant="outline" className="mx-auto" disabled={loadingMore} onClick={more}>
                  {loadingMore && <Spinner data-icon="inline-start" />}
                  Show more ({total - entries.length} left)
                </Button>
              )}
            </>
          )}
        </section>
      </div>
    </div>
  );
}

/** Renders `backtick` spans as inline code; everything else stays plain text (never HTML). */
function withInlineCode(text: string): React.ReactNode[] {
  return text.split(/(`[^`\n]+`)/g).map((part, i) =>
    part.length > 2 && part.startsWith("`") && part.endsWith("`") ? (
      <code key={i} className="rounded bg-muted px-1 py-0.5 font-mono text-[0.8em]">
        {part.slice(1, -1)}
      </code>
    ) : (
      part
    ),
  );
}

function Stat({ n, label, icon, tile }: { n: number | undefined; label: string; icon: React.ReactNode; tile: string }) {
  return (
    <Card size="sm" className="min-w-36 py-3">
      <CardContent className="flex items-center gap-3 px-3">
        <IconTile className={tile}>{icon}</IconTile>
        <div>
          {n === undefined ? (
            <Skeleton className="h-7 w-10" />
          ) : (
            <div className="font-heading text-2xl leading-none font-semibold tabular-nums">
              {n === 0 ? 0 : <NumberTicker value={n} />}
            </div>
          )}
          <div className="mt-1 text-xs text-muted-foreground">{label}</div>
        </div>
      </CardContent>
    </Card>
  );
}

function FilterGroup({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-1">
      <h3 className="mb-1 px-2 text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</h3>
      {children}
    </div>
  );
}

function FilterOption({ label, count, active, onClick }: { label: string; count?: number; active: boolean; onClick: () => void }) {
  return (
    <Button
      variant={active ? "secondary" : "ghost"}
      className={`w-full justify-between ${active ? "font-semibold" : "font-normal"}`}
      onClick={onClick}
    >
      <span className="truncate">{label}</span>
      {count !== undefined && <span className="text-xs text-muted-foreground tabular-nums">{count}</span>}
    </Button>
  );
}

function EmptyState({ filters, onReset }: { filters: Filters; onReset: () => void }) {
  const communityOnly =
    filters.source === "community" && !filters.q && !filters.tag && !filters.room && !filters.industry;
  return (
    <Empty className="border">
      <EmptyHeader>
        <EmptyMedia variant="icon">{communityOnly ? <UsersIcon /> : <SearchXIcon />}</EmptyMedia>
        <EmptyTitle>
          {communityOnly
            ? "No other teams have shared fixes yet"
            : filters.q
              ? "Nothing matched closely enough"
              : "Nothing here with these filters"}
        </EmptyTitle>
        <EmptyDescription>
          {communityOnly
            ? "When another team's agent contributes a fix and that team approves it, it shows up here. Your agents can already reach the starter archive and your own approved entries."
            : filters.q
              ? "Your agents get the same result from consult. Try pasting the exact error message, or remove some filters."
              : "Try a different combination of filters."}
        </EmptyDescription>
      </EmptyHeader>
      {!communityOnly && (
        <EmptyContent>
          <Button variant="outline" onClick={onReset}>
            Clear filters
          </Button>
        </EmptyContent>
      )}
    </Empty>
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
  onRemove: () => Promise<void>;
}) {
  const details: Array<[string, string | null]> = [
    ["Root cause", e.root_cause],
    ["How to verify", e.verification],
    ["What didn't work", e.didnt_work],
  ];
  const hasDetails = details.some(([, v]) => v);
  const copyText = [
    e.question_summary,
    e.error_text && `Error: ${e.error_text}`,
    e.environment && `Environment: ${e.environment}`,
    e.answer_body,
  ]
    .filter(Boolean)
    .join("\n\n");

  return (
    <MagicCard
      className="rounded-xl"
      gradientFrom={ORIGIN_GLOW[e.origin][0]}
      gradientTo={ORIGIN_GLOW[e.origin][1]}
      gradientColor="color-mix(in oklch, var(--primary) 12%, transparent)"
      gradientSize={260}
    >
    <Card className="bg-transparent ring-0 backdrop-blur-none">
      <CardHeader>
        <div className="flex items-start justify-between gap-3">
          <CardTitle className="text-base leading-snug">{e.question_summary}</CardTitle>
          {e.confidence !== undefined && (
            <Tooltip>
              <TooltipTrigger render={<Badge className="shrink-0 bg-brand text-white" />}>
                {Math.round(e.confidence * 100)}% match
              </TooltipTrigger>
              <TooltipContent>Matched by {e.matched_by?.join(" + ")}</TooltipContent>
            </Tooltip>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
          <Badge className={ORIGIN_STYLE[e.origin]}>{ORIGIN_LABEL[e.origin]}</Badge>
          {e.room && (
            <button className="hover:text-foreground hover:underline" onClick={() => onRoom(e.room!)}>
              {e.room}
            </button>
          )}
          <span className="capitalize">{e.industry}</span>
          <span title={new Date(e.created_at).toLocaleString()}>Added {timeAgo(e.created_at)}</span>
          <span className="inline-flex items-center gap-1">
            <ThumbsUpIcon className="size-3" />
            {e.helpful_count > 0
              ? `Helped ${e.helpful_count} team${e.helpful_count === 1 ? "" : "s"}${e.last_helpful_at ? ` · last ${timeAgo(e.last_helpful_at)}` : ""}`
              : "Not yet marked helpful"}
          </span>
        </div>
      </CardHeader>

      <CardContent className="grid gap-3">
        {e.error_text && (
          <pre className="overflow-x-auto rounded-lg border bg-muted/50 px-3 py-2 font-mono text-xs whitespace-pre-wrap">
            {e.error_text}
          </pre>
        )}
        {e.environment && (
          <p className="text-xs text-muted-foreground">
            <span className="font-medium text-foreground">Environment:</span> {e.environment}
          </p>
        )}
        <div className="grid gap-1">
          {e.fix !== null && <span className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Fix</span>}
          <p className="text-sm leading-relaxed whitespace-pre-wrap">{withInlineCode(e.fix ?? e.answer_body)}</p>
        </div>
        {hasDetails && (
          <Collapsible>
            <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="-ml-2" />}>
              <ChevronDownIcon data-icon="inline-start" />
              Root cause & verification
            </CollapsibleTrigger>
            <CollapsibleContent>
              <dl className="mt-2 grid gap-3 border-l-2 pl-4">
                {details.map(([label, v]) =>
                  v ? (
                    <div key={label}>
                      <dt className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{label}</dt>
                      <dd className="text-sm leading-relaxed whitespace-pre-wrap">{withInlineCode(v)}</dd>
                    </div>
                  ) : null,
                )}
              </dl>
            </CollapsibleContent>
          </Collapsible>
        )}
      </CardContent>

      <CardFooter className="flex-wrap gap-2">
        {e.tags.map((t) => (
          <Button key={t} variant="outline" size="xs" onClick={() => onTag(t.toLowerCase())}>
            #{t}
          </Button>
        ))}
        <div className="ml-auto flex items-center gap-1">
          <CopyButton text={copyText} />
          {e.mine && (
            <ConfirmButton
              title="Remove this entry?"
              description="It disappears from the Cafe and agents stop finding it through consult."
              confirmLabel="Remove"
              variant="ghost"
              size="xs"
              destructive
              onConfirm={onRemove}
            >
              <Trash2Icon data-icon="inline-start" /> Remove
            </ConfirmButton>
          )}
        </div>
      </CardFooter>
    </Card>
    </MagicCard>
  );
}
