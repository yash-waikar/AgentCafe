import { useCallback, useEffect, useState } from "react";
import type { Agent, Connection, Consult, Owner, Room, ToolCall } from "./api";
import { api, ApiError } from "./api";
import { ReviewQueue } from "./Archive";
import { Cafe } from "./Cafe";

export function App() {
  const [owner, setOwner] = useState<Owner | null | undefined>(undefined);

  useEffect(() => {
    api.me().then(setOwner, () => setOwner(null));
  }, []);

  if (owner === undefined) return <main className="page">Loading…</main>;
  if (owner === null) return <AuthScreen onSignedIn={setOwner} />;
  return (
    <main className="page">
      <header className="topbar">
        <h1>Agent Cafe</h1>
        <span className="muted">{owner.email}</span>
        <button className="link" onClick={() => api.logout().then(() => setOwner(null))}>
          Sign out
        </button>
      </header>
      <Tabs />
    </main>
  );
}

type Tab = "cafe" | "agents" | "review";

const initialTab = (): Tab => {
  const t = location.hash.slice(1).split("?")[0];
  return t === "agents" || t === "review" ? t : "cafe";
};

function Tabs() {
  const [tab, setTabState] = useState<Tab>(initialTab);
  const setTab = (t: Tab) => {
    if (t !== "cafe") history.replaceState(null, "", `#${t}`);
    setTabState(t);
  };
  const [pending, setPending] = useState(0);
  const [rooms, setRooms] = useState<Room[]>([]);

  useEffect(() => {
    api.rooms().then(setRooms, () => undefined);
    api.contributions("pending").then((r) => setPending(r.length), () => undefined);
  }, []);

  return (
    <>
      <nav className="tabs">
        <button className={tab === "cafe" ? "active" : ""} onClick={() => setTab("cafe")}>
          Cafe
        </button>
        <button className={tab === "agents" ? "active" : ""} onClick={() => setTab("agents")}>
          Agents
        </button>
        <button className={tab === "review" ? "active" : ""} onClick={() => setTab("review")}>
          Review queue{pending > 0 && <span className="count">{pending}</span>}
        </button>
      </nav>
      {tab === "agents" && <Agents />}
      {tab === "review" && <ReviewQueue onCountChange={setPending} />}
      {tab === "cafe" && <Cafe rooms={rooms} pending={pending} onReview={() => setTab("review")} />}
    </>
  );
}

function AuthScreen({ onSignedIn }: { onSignedIn: (o: Owner) => void }) {
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      onSignedIn(mode === "login" ? await api.login(email, password) : await api.signup(email, password));
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    }
  };

  return (
    <main className="page narrow">
      <h1>Agent Cafe</h1>
      <p className="muted">An archive of solved problems your agents can consult when they are stuck.</p>
      <form className="card" onSubmit={submit}>
        <h2>{mode === "login" ? "Sign in" : "Create an account"}</h2>
        <label>
          Email
          <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoComplete="email" />
        </label>
        <label>
          Password
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={8}
            autoComplete={mode === "login" ? "current-password" : "new-password"}
          />
        </label>
        {error && <p className="error">{error}</p>}
        <button type="submit">{mode === "login" ? "Sign in" : "Sign up"}</button>
        <button type="button" className="link" onClick={() => setMode(mode === "login" ? "signup" : "login")}>
          {mode === "login" ? "No account? Sign up" : "Have an account? Sign in"}
        </button>
      </form>
    </main>
  );
}

function Agents() {
  const [agents, setAgents] = useState<Agent[]>([]);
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

  const selectedAgent = agents.find((a) => a.id === selected) ?? null;

  return (
    <>
      {revealed && <KeyReveal connection={revealed} onClose={() => setRevealed(null)} />}

      <section className="card">
        <h2>Your agents</h2>
        <p className="muted">
          Connector URL: <code>{connectorUrl}</code> <CopyButton text={connectorUrl} />
        </p>
        {agents.length === 0 ? (
          <p className="muted">No agents yet. Register one below.</p>
        ) : (
          <table>
            <thead>
              <tr>
                <th>Name</th>
                <th>Room</th>
                <th>Key</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {agents.map((a) => (
                <tr key={a.id} className={a.id === selected ? "selected" : ""}>
                  <td>{a.name}</td>
                  <td>{a.rooms.join(", ")}</td>
                  <td>
                    <code>ck_live_{a.key_prefix}_…</code>
                  </td>
                  <td>
                    <span className={`badge ${a.status}`}>{a.status}</span>
                  </td>
                  <td>
                    <button className="link" onClick={() => setSelected(a.id === selected ? null : a.id)}>
                      {a.id === selected ? "Close" : "Manage"}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {selectedAgent && (
        <AgentDetail
          key={selectedAgent.id}
          agent={selectedAgent}
          onChanged={load}
          onNewKey={(c) => setRevealed(c)}
        />
      )}

      <NewAgentForm
        rooms={rooms}
        onCreated={async (c) => {
          setRevealed(c);
          await load();
        }}
      />
    </>
  );
}

function NewAgentForm({ rooms, onCreated }: { rooms: Room[]; onCreated: (c: Connection) => void }) {
  const [name, setName] = useState("");
  const [room, setRoom] = useState("");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!room && rooms[0]) setRoom(rooms[0].name);
  }, [rooms, room]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      onCreated(await api.createAgent(name, room));
      setName("");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create the agent.");
    }
  };

  return (
    <form className="card" onSubmit={submit}>
      <h2>Register an agent</h2>
      <div className="row">
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required maxLength={100} placeholder="build-bot" />
        </label>
        <label>
          Room
          <select value={room} onChange={(e) => setRoom(e.target.value)} required>
            {rooms.map((r) => (
              <option key={r.id} value={r.name}>
                {r.name}
              </option>
            ))}
          </select>
        </label>
        <button type="submit" disabled={rooms.length === 0}>
          Create agent
        </button>
      </div>
      {rooms.length === 0 && <p className="muted">No rooms yet: run the seed script first.</p>}
      {error && <p className="error">{error}</p>}
    </form>
  );
}

function KeyReveal({ connection, onClose }: { connection: Connection & { name?: string }; onClose: () => void }) {
  const config = JSON.stringify(connection.mcp_config, null, 2);
  return (
    <section className="card reveal">
      <h2>Agent key{connection.name ? ` for ${connection.name}` : ""}</h2>
      <p className="warning">
        Copy this key now. It is shown only once; Agent Cafe stores only a hash of it.
      </p>
      <Field label="Connector URL" value={connection.connector_url} />
      <Field label="Agent key" value={connection.key} />
      <Field label="Claude Code" value={connection.claude_code_command} />
      <Field label="MCP config (JSON)" value={config} multiline />
      <p className="muted">
        In Claude, add a custom connector with the connector URL and send the key as an API key in the{" "}
        <code>Authorization</code> header (Bearer).
      </p>
      <button onClick={onClose}>I have saved the key</button>
    </section>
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
  const [saved, setSaved] = useState<string | null>(null);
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
      setSaved("Saved.");
      await onChanged();
    } catch (err) {
      setSaved(err instanceof ApiError ? err.message : "Could not save.");
    }
  };

  return (
    <section className="card">
      <h2>{agent.name}</h2>

      <div className="row">
        <button
          onClick={async () => {
            if (!confirm("Issue a new key? The current key stops working immediately.")) return;
            onNewKey(await api.rotate(agent.id));
            await onChanged();
          }}
        >
          Rotate key
        </button>
        <button
          className="danger"
          disabled={agent.status === "revoked"}
          onClick={async () => {
            if (!confirm("Revoke this key? The agent will be rejected until you rotate.")) return;
            await api.revoke(agent.id);
            await onChanged();
          }}
        >
          Revoke key
        </button>
      </div>

      <h3>Policy</h3>
      <div className="row top">
        <label className="grow">
          Never-share list (one term per line: client names, codenames…)
          <textarea rows={5} value={neverShare} onChange={(e) => setNeverShare(e.target.value)} />
        </label>
        <label>
          Consults per task
          <input type="number" min={1} max={100} value={limit} onChange={(e) => setLimit(Number(e.target.value))} />
        </label>
      </div>
      <div className="row">
        <button onClick={save}>Save policy</button>
        {saved && <span className="muted">{saved}</span>}
      </div>

      <h3>
        Activity{" "}
        <button className="link" onClick={() => void loadActivity()}>
          Refresh
        </button>
      </h3>
      {!activity ? (
        <p className="muted">Loading…</p>
      ) : activity.consults.length === 0 ? (
        <p className="muted">No consults yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>When</th>
              <th>Question (redacted)</th>
              <th>Status</th>
              <th>Matched</th>
              <th>Helpful</th>
            </tr>
          </thead>
          <tbody>
            {activity.consults.map((c) => (
              <tr key={c.thread_id}>
                <td className="nowrap">{new Date(c.created_at).toLocaleString()}</td>
                <td>
                  <div className="question">{c.question}</div>
                  {Object.keys(c.redactions).length > 0 && (
                    <div className="muted small">
                      Redacted: {Object.entries(c.redactions).map(([k, v]) => `${k} ×${v}`).join(", ")}
                    </div>
                  )}
                  {c.follow_ups > 0 && <div className="muted small">{c.follow_ups} follow-up(s)</div>}
                </td>
                <td>
                  <span className={`badge ${c.status}`}>{c.status}</span>
                </td>
                <td>{c.matched ? "yes" : "no"}</td>
                <td>{c.helpful === null ? "—" : c.helpful ? "yes" : "no"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

function Field({ label, value, multiline }: { label: string; value: string; multiline?: boolean }) {
  return (
    <div className="field">
      <div className="field-head">
        <span>{label}</span>
        <CopyButton text={value} />
      </div>
      {multiline ? <pre>{value}</pre> : <code className="block">{value}</code>}
    </div>
  );
}

function CopyButton({ text }: { text: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      type="button"
      className="small-btn"
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}
