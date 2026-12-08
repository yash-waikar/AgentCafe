import {
  BotIcon,
  CoffeeIcon,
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
import { useCallback, useEffect, useState } from "react";
import { CopyButton, CopyField, ConfirmButton, redactionSummary, timeAgo } from "@/components/common";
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
import { TooltipProvider } from "@/components/ui/tooltip";
import type { Theme } from "@/lib/theme";
import { useTheme } from "@/lib/theme";
import type { Agent, Connection, Consult, Owner, Room, ToolCall } from "./api";
import { api, ApiError } from "./api";
import { ReviewQueue } from "./Archive";
import { Cafe } from "./Cafe";

export function App() {
  const [owner, setOwner] = useState<Owner | null | undefined>(undefined);
  useTheme();

  useEffect(() => {
    api.me().then(setOwner, () => setOwner(null));
  }, []);

  return (
    <TooltipProvider>
      {owner === undefined ? (
        <div className="flex min-h-svh items-center justify-center">
          <Spinner className="size-6" />
        </div>
      ) : owner === null ? (
        <AuthScreen onSignedIn={setOwner} />
      ) : (
        <Shell owner={owner} onSignOut={() => api.logout().then(() => setOwner(null))} />
      )}
    </TooltipProvider>
  );
}

function Brand() {
  return (
    <div className="flex items-center gap-2 font-heading text-base font-semibold">
      <span className="flex size-7 items-center justify-center rounded-lg bg-primary text-primary-foreground">
        <CoffeeIcon className="size-4" />
      </span>
      Agent Cafe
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
        <div className="flex h-14 items-center gap-6 px-4 md:px-8">
          <Brand />
          <TabsList variant="line" className="h-14">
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
          <div className="ml-auto">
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

function AccountMenu({ owner, onSignOut }: { owner: Owner; onSignOut: () => void }) {
  const [theme, setTheme] = useTheme();
  return (
    <DropdownMenu>
      <DropdownMenuTrigger render={<Button variant="ghost" />}>
        <span className="flex size-6 items-center justify-center rounded-full bg-muted text-xs font-semibold uppercase">
          {owner.email[0]}
        </span>
        <span className="hidden max-w-48 truncate sm:inline">{owner.email}</span>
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
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted/40 p-6">
      <Brand />
      <Card className="w-full max-w-sm">
        <CardHeader>
          <CardTitle>{mode === "login" ? "Sign in" : "Create an account"}</CardTitle>
          <CardDescription>An archive of solved problems your agents can consult when they are stuck.</CardDescription>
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
                <Button type="submit" disabled={busy}>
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
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Agents</h1>
          <p className="text-sm text-muted-foreground">
            Each agent gets its own key, room and never-share list. Keys are shown once.
          </p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border bg-muted/40 py-1 pr-1 pl-3 text-sm">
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
                    <TableHead>Room</TableHead>
                    <TableHead>Key</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {agents.map((a) => (
                    <TableRow key={a.id} data-state={a.id === selected ? "selected" : undefined}>
                      <TableCell className="font-medium">{a.name}</TableCell>
                      <TableCell>{a.rooms.join(", ")}</TableCell>
                      <TableCell>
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
            <Button type="submit" disabled={rooms.length === 0 || busy}>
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
    <Card className="ring-2 ring-primary/30">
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
        <CopyField label="Claude Code" value={connection.claude_code_command} />
        <CopyField label="MCP config (JSON)" value={JSON.stringify(connection.mcp_config, null, 2)} multiline />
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

      <Card>
        <CardHeader>
          <CardTitle>Activity</CardTitle>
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
    </div>
  );
}
