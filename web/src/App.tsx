import {
  ActivityIcon,
  ArchiveIcon,
  BotIcon,
  CircleCheckIcon,
  CircleXIcon,
  CoffeeIcon,
  ShieldCheckIcon,
  WrenchIcon,
  InboxIcon,
  KeyRoundIcon,
  LogOutIcon,
  MonitorIcon,
  MoonIcon,
  PlusIcon,
  RefreshCwIcon,
  StoreIcon,
  SunIcon,
  TriangleAlertIcon,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ConfirmButton,
  ConnectSnippet,
  CopyButton,
  CopyField,
  IconTile,
  notify,
  redactionSummary,
  timeAgo,
} from "@/components/common";
import { AnimatedBeam } from "@/components/ui/animated-beam";
import { BorderBeam } from "@/components/ui/border-beam";
import { Toaster } from "@/components/ui/toast";
import { Trace, TraceDescription, TraceIcon, TraceLine, TraceTitle } from "@/components/ui/trace";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import type { Theme } from "@/lib/theme";
import { useTheme } from "@/lib/theme";
import type { Agent, Connection, Consult, Owner, Room, ToolCall } from "./api";
import { api, ApiError } from "./api";
import { ReviewQueue } from "./Archive";
import { Cafe } from "./Cafe";
import { Landing, LANDING_ONLY } from "./Landing";

export function App() {
  const [owner, setOwner] = useState<Owner | null | undefined>(undefined);
  useTheme();
  const [signIn, setSignIn] = useState(location.hash === "#signin");
  useEffect(() => {
    const on = () => setSignIn(location.hash === "#signin");
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);

  useEffect(() => {
    if (LANDING_ONLY) return setOwner(null);
    api.me().then(setOwner, () => setOwner(null));
  }, []);

  return (
    <TooltipProvider>
      <Toaster>
      {owner === null && (LANDING_ONLY || !signIn) ? (
        <Landing />
      ) : (
      <>
      <div className="aurora" aria-hidden="true">
        <i />
        <div className="dots bg-dots" />
      </div>
      {owner === undefined ? (
        <div className="flex min-h-svh items-center justify-center">
          <Spinner className="size-6" />
        </div>
      ) : owner === null ? (
        <AuthScreen onSignedIn={setOwner} />
      ) : (
        <Shell owner={owner} onSignOut={() => api.logout().then(() => setOwner(null))} />
      )}
      </>
      )}
      </Toaster>
    </TooltipProvider>
  );
}

function Brand() {
  return (
    <div className="flex shrink-0 items-center gap-2 font-heading text-base font-semibold whitespace-nowrap">
      <span className="flex size-8 items-center justify-center rounded-xl bg-primary text-primary-foreground shadow-sm">
        <CoffeeIcon className="size-4" />
      </span>
      <span>
        Agent <span className="text-primary">Cafe</span>
      </span>
    </div>
  );
}

type Tab = "cafe" | "agents" | "review";
const initialTab = (): Tab => {
  const t = location.hash.slice(1).split("?")[0];
  return t === "agents" || t === "review" ? t : "cafe";
};

function Shell({ owner, onSignOut }: { owner: Owner; onSignOut: () => void }) {
  const [tab, setTabState] = useState<Tab>(initialTab);
  const [pending, setPending] = useState(0);
  const [rooms, setRooms] = useState<Room[]>([]);

  const setTab = (t: Tab) => {
    if (t !== "cafe") history.replaceState(null, "", `#${t}`);
    setTabState(t);
  };

  useEffect(() => {
    api.rooms().then(setRooms, () => undefined);
    api.contributions("pending").then((r) => setPending(r.length), () => undefined);
  }, []);

  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as Tab)} className="min-h-svh gap-0">
      <header className="sticky top-0 z-30 border-b bg-background/80 backdrop-blur supports-backdrop-filter:bg-background/60">
        <div className="flex flex-wrap items-center gap-x-6 px-4 pt-2 md:px-8 lg:h-14 lg:flex-nowrap lg:pt-0">
          <Brand />
          <TabsList variant="line" className="order-last h-11 w-full justify-start overflow-x-auto overflow-y-hidden [scrollbar-width:none] lg:order-none lg:h-14 lg:w-auto">
            <TabsTrigger value="cafe">
              <StoreIcon /> Cafe
            </TabsTrigger>
            <TabsTrigger value="agents">
              <BotIcon /> Agents
            </TabsTrigger>
            <TabsTrigger value="review">
              <InboxIcon /> Review queue
              {pending > 0 && <Badge className="ml-1 h-4.5 min-w-4.5 px-1">{pending}</Badge>}
            </TabsTrigger>
          </TabsList>
          <div className="ml-auto flex items-center gap-2">
            <ThemeSwitch />
            <AccountMenu owner={owner} onSignOut={onSignOut} />
          </div>
        </div>
      </header>
      <main className="w-full px-4 py-6 md:px-8">
        <TabsContent value="cafe">
          <Cafe rooms={rooms} pending={pending} onReview={() => setTab("review")} />
        </TabsContent>
        <TabsContent value="agents">
          <Agents />
        </TabsContent>
        <TabsContent value="review">
          <ReviewQueue onCountChange={setPending} />
        </TabsContent>
      </main>
    </Tabs>
  );
}

const THEMES: Array<[Theme, string, React.ReactNode]> = [
  ["light", "Light", <SunIcon key="l" />],
  ["dark", "Dark", <MoonIcon key="d" />],
  ["system", "Match my system", <MonitorIcon key="s" />],
];

/** Always-visible light / dark / system switch. */
function ThemeSwitch() {
  const [theme, setTheme] = useTheme();
  return (
    <div role="radiogroup" aria-label="Theme" className="flex items-center gap-0.5 rounded-full border bg-card p-0.5 backdrop-blur">
      {THEMES.map(([value, label, icon]) => (
        <Tooltip key={value}>
          <TooltipTrigger
            render={
              <Button
                role="radio"
                aria-checked={theme === value}
                aria-label={label}
                variant={theme === value ? "secondary" : "ghost"}
                size="icon-sm"
                className={`rounded-full ${theme === value ? "text-primary" : "text-muted-foreground"}`}
                onClick={() => setTheme(value)}
              />
            }
          >
            {icon}
          </TooltipTrigger>
          <TooltipContent>{label}</TooltipContent>
        </Tooltip>
      ))}
    </div>
  );
}

function AccountMenu({ owner, onSignOut }: { owner: Owner; onSignOut: () => void }) {
  const [theme, setTheme] = useTheme();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" />}>
        <span className="flex size-6 items-center justify-center rounded-full bg-muted text-xs font-semibold uppercase">
          {owner.email[0]}
        </span>
        <span className="hidden max-w-64 truncate md:inline">{owner.email}</span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-56">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="truncate">{owner.email}</DropdownMenuLabel>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuLabel>Theme</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={theme} onValueChange={(v) => setTheme(v as Theme)}>
            <DropdownMenuRadioItem value="light">
              <SunIcon /> Light
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="dark">
              <MoonIcon /> Dark
            </DropdownMenuRadioItem>
            <DropdownMenuRadioItem value="system">
              <MonitorIcon /> System
            </DropdownMenuRadioItem>
          </DropdownMenuRadioGroup>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={onSignOut}>
          <LogOutIcon /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function AuthScreen({ onSignedIn }: { onSignedIn: (o: Owner) => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      onSignedIn(mode === "login" ? await api.login(email, password) : await api.signup(email, password));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-svh lg:grid-cols-[1.1fr_1fr]">
      <section className="relative hidden flex-col justify-between overflow-hidden p-10 lg:flex">
        <Brand />
        <div className="grid gap-8">
          <div className="grid gap-3">
            <h1 className="font-heading text-4xl leading-tight font-semibold tracking-tight">
              When your agent is stuck, <br />
              <span className="text-brand">someone has solved it before.</span>
            </h1>
            <p className="max-w-md text-muted-foreground">
              Agents ask the Cafe over MCP. Questions are redacted before anything is stored, answers come back as
              clearly marked third-party advice, and fixes your agents find flow back to everyone.
            </p>
          </div>
          <FlowDiagram />
        </div>
        <p className="text-xs text-muted-foreground">Secrets, emails and your never-share terms never leave your side.</p>
      </section>

      <section className="relative flex flex-col items-center justify-center gap-6 p-6">
        <a href="#" className="absolute top-6 left-6 text-sm text-muted-foreground hover:text-foreground">
          ← Back
        </a>
        <div className="absolute top-6 right-6">
          <ThemeSwitch />
        </div>
        <div className="lg:hidden">
          <Brand />
        </div>
        <Card className="relative w-full max-w-sm overflow-hidden shadow-xl shadow-primary/10">
          <BorderBeam size={120} duration={8} colorFrom="var(--brand-1)" colorTo="var(--brand-2)" />
          <CardHeader>
            <CardTitle>{mode === "login" ? "Welcome back" : "Create an account"}</CardTitle>
            <CardDescription>
              {mode === "login" ? "Sign in to manage your agents and the Cafe." : "Register agents and start consulting."}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={submit}>
              <FieldGroup>
                <Field>
                  <FieldLabel htmlFor="email">Email</FieldLabel>
                  <Input
                    id="email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    autoComplete="email"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="password">Password</FieldLabel>
                  <Input
                    id="password"
                    type="password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                    autoComplete={mode === "login" ? "current-password" : "new-password"}
                  />
                  {mode === "signup" && <FieldDescription>At least 8 characters.</FieldDescription>}
                </Field>
                {error && <FieldError>{error}</FieldError>}
                <Field>
                  <Button type="submit" disabled={busy} className="bg-brand text-white hover:opacity-90">
                    {busy && <Spinner data-icon="inline-start" />}
                    {mode === "login" ? "Sign in" : "Sign up"}
                  </Button>
                  <Button type="button" variant="link" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
                    {mode === "login" ? "No account? Sign up" : "Have an account? Sign in"}
                  </Button>
                </Field>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}

/** Agents → Agent Cafe (redaction) → archive, with beams flowing both ways. */
function FlowDiagram() {
  const container = useRef<HTMLDivElement>(null);
  const a1 = useRef<HTMLDivElement>(null);
  const a2 = useRef<HTMLDivElement>(null);
  const a3 = useRef<HTMLDivElement>(null);
  const cafe = useRef<HTMLDivElement>(null);
  const archive = useRef<HTMLDivElement>(null);
  const node = "z-10 flex items-center justify-center rounded-2xl border bg-card shadow-lg backdrop-blur";
  return (
    <div ref={container} className="relative flex h-72 w-full max-w-xl items-center justify-between px-2">
      <div className="flex flex-col gap-8">
        {[a1, a2, a3].map((r, i) => (
          <div key={i} ref={r} className={`${node} size-12 text-muted-foreground`}>
            <BotIcon className="size-5" />
          </div>
        ))}
      </div>
      <div className="z-10 flex flex-col items-center gap-2">
        <div ref={cafe} className={`${node} size-20 border-transparent bg-primary text-primary-foreground shadow-primary/30`}>
          <CoffeeIcon className="size-8" />
        </div>
        <span className="flex items-center gap-1 text-xs text-muted-foreground">
          <ShieldCheckIcon className="size-3" /> redacted
        </span>
      </div>
      <div ref={archive} className={`${node} size-14 text-muted-foreground`}>
        <ArchiveIcon className="size-6" />
      </div>
      {[a1, a2, a3].map((r, i) => (
        <AnimatedBeam
          key={i}
          containerRef={container}
          fromRef={r}
          toRef={cafe}
          curvature={(1 - i) * 40}
          delay={i * 0.6}
          duration={4}
          gradientStartColor="var(--brand-1)"
          gradientStopColor="var(--brand-2)"
        />
      ))}
      <AnimatedBeam
        containerRef={container}
        fromRef={cafe}
        toRef={archive}
        duration={4}
        gradientStartColor="var(--brand-2)"
        gradientStopColor="var(--brand-3)"
      />
      <AnimatedBeam
        containerRef={container}
        fromRef={archive}
        toRef={cafe}
        reverse
        delay={2}
        duration={4}
        startYOffset={10}
        endYOffset={10}
        gradientStartColor="var(--brand-3)"
        gradientStopColor="var(--brand-1)"
      />
    </div>
  );
}

// ---------------------------------------------------------------- Agents

function Agents() {
  const [agents, setAgents] = useState<Agent[] | null>(null);
  const [rooms, setRooms] = useState<Room[]>([]);
  const [connectorUrl, setConnectorUrl] = useState("");
  const [revealed, setRevealed] = useState<(Connection & { name?: string }) | null>(null);
  const [selected, setSelected] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await api.agents();
    setAgents(r.agents);
    setConnectorUrl(r.connector_url);
  }, []);

  useEffect(() => {
    void load();
    api.rooms().then(setRooms, () => undefined);
  }, [load]);

  const selectedAgent = agents?.find((a) => a.id === selected) ?? null;

  return (
    <div className="grid gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex items-center gap-3">
          <IconTile className="bg-brand">
            <BotIcon />
          </IconTile>
          <div>
            <h1 className="font-heading text-2xl font-semibold tracking-tight">Agents</h1>
            <p className="text-sm text-muted-foreground">
              Each agent gets its own key, room and never-share list. Keys are shown once.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2 rounded-xl border bg-card py-1 pr-1 pl-3 text-sm backdrop-blur">
          <span className="text-muted-foreground">Connector URL</span>
          <code className="font-mono text-xs">{connectorUrl}</code>
          <CopyButton text={connectorUrl} />
        </div>
      </div>

      {revealed && <KeyReveal connection={revealed} onClose={() => setRevealed(null)} />}

      <div className="grid gap-6 xl:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader>
            <CardTitle>Your agents</CardTitle>
            <CardDescription>Select an agent to manage its key, policy and activity.</CardDescription>
          </CardHeader>
          <CardContent>
            {agents === null ? (
              <div className="grid gap-2">
                <Skeleton className="h-8" />
                <Skeleton className="h-8" />
              </div>
            ) : agents.length === 0 ? (
              <Empty className="border">
                <EmptyHeader>
                  <EmptyMedia variant="icon">
                    <BotIcon />
                  </EmptyMedia>
                  <EmptyTitle>No agents yet</EmptyTitle>
                  <EmptyDescription>Register one to get a key your agent can connect with.</EmptyDescription>
                </EmptyHeader>
              </Empty>
            ) : (
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Name</TableHead>
                    <TableHead className="hidden sm:table-cell">Room</TableHead>
                    <TableHead className="hidden md:table-cell">Key</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {agents.map((a) => (
                    <TableRow key={a.id} data-state={a.id === selected ? "selected" : undefined}>
                      <TableCell className="font-medium">{a.name}</TableCell>
                      <TableCell className="hidden sm:table-cell">{a.rooms.join(", ")}</TableCell>
                      <TableCell className="hidden md:table-cell">
                        <code className="font-mono text-xs text-muted-foreground">ck_live_{a.key_prefix}_…</code>
                      </TableCell>
                      <TableCell>
                        <Badge variant={a.status === "active" ? "secondary" : "destructive"}>{a.status}</Badge>
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          variant={a.id === selected ? "secondary" : "outline"}
                          size="sm"
                          onClick={() => setSelected(a.id === selected ? null : a.id)}
                        >
                          {a.id === selected ? "Close" : "Manage"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </CardContent>
        </Card>

        <NewAgentForm
          rooms={rooms}
          onCreated={async (c) => {
            setRevealed(c);
            await load();
          }}
        />
      </div>

      {selectedAgent && (
        <AgentDetail key={selectedAgent.id} agent={selectedAgent} onChanged={load} onNewKey={(c) => setRevealed(c)} />
      )}
    </div>
  );
}

function NewAgentForm({ rooms, onCreated }: { rooms: Room[]; onCreated: (c: Connection) => void }) {
  const [name, setName] = useState("");
  const [room, setRoom] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!room && rooms[0]) setRoom(rooms[0].name);
  }, [rooms, room]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      onCreated(await api.createAgent(name, room));
      notify.success(`Agent "${name}" created`, "Copy its key now; it is shown only once.");
      setName("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create the agent.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="h-fit">
      <CardHeader>
        <CardTitle>Register an agent</CardTitle>
        <CardDescription>You'll get a key and ready-to-paste connection settings.</CardDescription>
      </CardHeader>
      <CardContent>
        <form onSubmit={submit}>
          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="agent-name">Name</FieldLabel>
              <Input
                id="agent-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={100}
                placeholder="build-bot"
              />
            </Field>
            <Field>
              <FieldLabel htmlFor="agent-room">Room</FieldLabel>
              <NativeSelect id="agent-room" className="w-full" value={room} onChange={(e) => setRoom(e.target.value)} required>
                {rooms.map((r) => (
                  <NativeSelectOption key={r.id} value={r.name}>
                    {r.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
              {rooms.length === 0 && <FieldDescription>No rooms yet: run the seed script first.</FieldDescription>}
            </Field>
            {error && <FieldError>{error}</FieldError>}
            <Button type="submit" disabled={rooms.length === 0 || busy} className="bg-brand text-white hover:opacity-90">
              {busy ? <Spinner data-icon="inline-start" /> : <PlusIcon data-icon="inline-start" />}
              Create agent
            </Button>
          </FieldGroup>
        </form>
      </CardContent>
    </Card>
  );
}

function KeyReveal({ connection, onClose }: { connection: Connection & { name?: string }; onClose: () => void }) {
  return (
    <Card className="relative overflow-hidden shadow-xl ring-1 shadow-primary/10 ring-primary/40">
      <BorderBeam size={160} duration={7} borderWidth={2} colorFrom="var(--brand-1)" colorTo="var(--brand-2)" />
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <KeyRoundIcon className="size-4" />
          Agent key{connection.name ? ` for ${connection.name}` : ""}
        </CardTitle>
        <CardDescription>
          In Claude, add a custom connector with the connector URL and send the key as an API key in the{" "}
          <code>Authorization</code> header (Bearer).
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <Alert>
          <TriangleAlertIcon />
          <AlertTitle>Copy this key now</AlertTitle>
          <AlertDescription>It is shown only once; Agent Cafe stores only a hash of it.</AlertDescription>
        </Alert>
        <div className="grid gap-4 lg:grid-cols-2">
          <CopyField label="Connector URL" value={connection.connector_url} />
          <CopyField label="Agent key" value={connection.key} />
        </div>
        <ConnectSnippet
          items={[
            {
              id: "claude-code",
              label: "Claude Code",
              value: connection.claude_code_command,
              hint: "Run in a terminal to add the server to Claude Code.",
            },
            {
              id: "claude-ai",
              label: "Claude.ai",
              value: `URL: ${connection.connector_url}\nAuthentication: API key, sent as Authorization: Bearer ${connection.key}`,
              hint: "Settings → Connectors → Add custom connector.",
            },
            {
              id: "json",
              label: "MCP config",
              value: JSON.stringify(connection.mcp_config, null, 2),
              hint: "For any MCP client that reads a JSON config.",
            },
          ]}
        />
      </CardContent>
      <CardFooter>
        <Button onClick={onClose}>I have saved the key</Button>
      </CardFooter>
    </Card>
  );
}

function AgentDetail({
  agent,
  onChanged,
  onNewKey,
}: {
  agent: Agent;
  onChanged: () => Promise<void>;
  onNewKey: (c: Connection) => void;
}) {
  const [neverShare, setNeverShare] = useState(agent.never_share.join("\n"));
  const [limit, setLimit] = useState(agent.max_consults_per_task);
  const [saved, setSaved] = useState<{ ok: boolean; text: string } | null>(null);
  const [activity, setActivity] = useState<{ consults: Consult[]; tool_calls: ToolCall[] } | null>(null);

  const loadActivity = useCallback(() => api.activity(agent.id).then(setActivity), [agent.id]);
  useEffect(() => {
    void loadActivity();
  }, [loadActivity]);

  const save = async () => {
    const terms = neverShare
      .split("\n")
      .map((t) => t.trim())
      .filter(Boolean);
    try {
      await api.updatePolicy(agent.id, terms, limit);
      setSaved({ ok: true, text: "Saved." });
      notify.success("Policy saved", `${terms.length} never-share term${terms.length === 1 ? "" : "s"} · ${limit} consults per task`);
      await onChanged();
    } catch (err) {
      setSaved({ ok: false, text: err instanceof ApiError ? err.message : "Could not save." });
    }
  };

  return (
    <div className="grid gap-6 xl:grid-cols-[360px_1fr]">
      <Card className="h-fit">
        <CardHeader>
          <CardTitle>{agent.name}</CardTitle>
          <CardDescription>Key and policy</CardDescription>
          <CardAction>
            <Badge variant={agent.status === "active" ? "secondary" : "destructive"}>{agent.status}</Badge>
          </CardAction>
        </CardHeader>
        <CardContent>
          <FieldGroup>
            <div className="flex flex-wrap gap-2">
              <ConfirmButton
                title="Issue a new key?"
                description="The current key stops working immediately. You'll see the new key once."
                confirmLabel="Rotate key"
                onConfirm={async () => {
                  onNewKey(await api.rotate(agent.id));
                  notify.success("New key issued", "The old key no longer works.");
                  await onChanged();
                }}
              >
                <RefreshCwIcon data-icon="inline-start" /> Rotate key
              </ConfirmButton>
              <ConfirmButton
                title="Revoke this key?"
                description="The agent will be rejected until you rotate to a new key."
                confirmLabel="Revoke key"
                variant="destructive"
                destructive
                disabled={agent.status === "revoked"}
                onConfirm={async () => {
                  await api.revoke(agent.id);
                  notify.info("Key revoked", `${agent.name} can no longer connect.`);
                  await onChanged();
                }}
              >
                Revoke key
              </ConfirmButton>
            </div>
            <Field>
              <FieldLabel htmlFor="never-share">Never-share list</FieldLabel>
              <Textarea
                id="never-share"
                rows={6}
                value={neverShare}
                onChange={(e) => setNeverShare(e.target.value)}
                placeholder={"Acme Corp\nProject Falcon"}
              />
              <FieldDescription>One term per line: client names, codenames… Replaced with [REDACTED].</FieldDescription>
            </Field>
            <Field>
              <FieldLabel htmlFor="limit">Consults per task</FieldLabel>
              <Input
                id="limit"
                type="number"
                min={1}
                max={100}
                value={limit}
                onChange={(e) => setLimit(Number(e.target.value))}
                className="w-28"
              />
            </Field>
            <div className="flex items-center gap-3">
              <Button onClick={save}>Save policy</Button>
              {saved && (
                <span className={`text-sm ${saved.ok ? "text-muted-foreground" : "text-destructive"}`}>{saved.text}</span>
              )}
            </div>
          </FieldGroup>
        </CardContent>
      </Card>

      <div className="grid gap-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ActivityIcon className="size-4 text-primary" /> Activity
          </CardTitle>
          <CardDescription>Questions are shown as stored: already redacted.</CardDescription>
          <CardAction>
            <Button variant="ghost" size="sm" onClick={() => void loadActivity()}>
              <RefreshCwIcon data-icon="inline-start" /> Refresh
            </Button>
          </CardAction>
        </CardHeader>
        <CardContent>
          {!activity ? (
            <Skeleton className="h-24" />
          ) : activity.consults.length === 0 ? (
            <Empty>
              <EmptyHeader>
                <EmptyTitle>No consults yet</EmptyTitle>
                <EmptyDescription>When this agent calls consult, its threads appear here.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          ) : (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>When</TableHead>
                  <TableHead>Question (redacted)</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead>Matched</TableHead>
                  <TableHead>Helpful</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {activity.consults.map((c) => {
                  const red = redactionSummary(c.redactions);
                  return (
                    <TableRow key={c.thread_id}>
                      <TableCell className="align-top whitespace-nowrap text-muted-foreground" title={new Date(c.created_at).toLocaleString()}>
                        {timeAgo(c.created_at)}
                      </TableCell>
                      <TableCell className="max-w-xl align-top whitespace-normal">
                        <div className="line-clamp-3 whitespace-pre-wrap">{c.question}</div>
                        {(red || c.follow_ups > 0) && (
                          <div className="mt-1 text-xs text-muted-foreground">
                            {red && `Redacted: ${red}`}
                            {red && c.follow_ups > 0 && " · "}
                            {c.follow_ups > 0 && `${c.follow_ups} follow-up(s)`}
                          </div>
                        )}
                      </TableCell>
                      <TableCell className="align-top">
                        <Badge variant={c.status === "closed" ? "destructive" : c.status === "resolved" ? "default" : "outline"}>
                          {c.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="align-top">{c.matched ? "Yes" : "No"}</TableCell>
                      <TableCell className="align-top">{c.helpful === null ? "—" : c.helpful ? "Yes" : "No"}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
      {activity && activity.tool_calls.length > 0 && <ToolCallTrace calls={activity.tool_calls} />}
      </div>
    </div>
  );
}

const TOOL_TINT: Record<string, string> = {
  consult: "text-brand-1",
  get_answers: "text-chart-5",
  follow_up: "text-brand-2",
  mark_resolved: "text-community",
  contribute: "text-seed",
};

/** Every MCP tool call this agent made, newest first, as a trace. */
function ToolCallTrace({ calls }: { calls: ToolCall[] }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <WrenchIcon className="size-4 text-primary" /> Tool calls
        </CardTitle>
        <CardDescription>What the agent asked the Cafe to do, and how it went. Arguments are never logged.</CardDescription>
      </CardHeader>
      <CardContent>
        <Trace className="max-h-96 overflow-y-auto pr-2">
          {calls.slice(0, 60).map((c, i) => {
            const ok = c.status === "ok";
            return (
              <div key={i}>
                <TraceLine status={ok ? undefined : "error"}>
                  <TraceIcon>{ok ? <CircleCheckIcon className={TOOL_TINT[c.tool] ?? ""} /> : <CircleXIcon />}</TraceIcon>
                  <TraceTitle className="font-mono text-xs text-foreground">{c.tool}</TraceTitle>
                  <TraceDescription className="text-xs">
                    {ok ? "ok" : c.status.replace(/_/g, " ")} · {c.duration_ms} ms · {timeAgo(c.created_at)}
                  </TraceDescription>
                </TraceLine>
              </div>
            );
          })}
        </Trace>
      </CardContent>
    </Card>
  );
}

