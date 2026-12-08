import { useCallback, useEffect, useState } from "react";
import type { ArchiveEntry, Contribution, EntryFields, Room } from "./api";
import { api, ApiError } from "./api";

const FIELD_LABELS: Array<[keyof EntryFields, string, number]> = [
  ["title", "Title — the problem in one line someone would search for", 1],
  ["error_text", "Exact error message or symptom", 3],
  ["environment", "Environment — versions and platform", 1],
  ["root_cause", "Root cause", 3],
  ["fix", "Fix — commands or a minimal change", 5],
  ["verification", "How to verify it worked", 2],
  ["didnt_work", "What did not work", 3],
];

function emptyToUndefined(f: Record<string, string>): EntryFields {
  const out: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(f)) out[k] = v.trim() === "" ? undefined : v;
  return out as unknown as EntryFields;
}

function FieldsEditor({ value, onChange }: { value: Record<string, string>; onChange: (v: Record<string, string>) => void }) {
  return (
    <>
      {FIELD_LABELS.map(([key, label, rows]) => (
        <label key={key}>
          {label}
          {rows === 1 ? (
            <input value={value[key] ?? ""} onChange={(e) => onChange({ ...value, [key]: e.target.value })} />
          ) : (
            <textarea rows={rows} value={value[key] ?? ""} onChange={(e) => onChange({ ...value, [key]: e.target.value })} />
          )}
        </label>
      ))}
    </>
  );
}

function EntryCard({ e, onRemove }: { e: ArchiveEntry; onRemove?: () => void }) {
  return (
    <div className="entry">
      <div className="entry-head">
        <strong>{e.question_summary}</strong>
        <span className="muted small">
          {e.source} · {e.room ?? ""} · added {e.created_at.slice(0, 10)} · helpful for {e.helpful_count} owner(s)
          {e.confidence !== undefined && ` · confidence ${e.confidence} (${e.matched_by?.join(", ")})`}
        </span>
      </div>
      {e.error_text && <code className="block">{e.error_text}</code>}
      {e.environment && <div className="muted small">Environment: {e.environment}</div>}
      <div className="question">{e.answer_body}</div>
      {e.mine && onRemove && (
        <button className="link danger-link" onClick={onRemove}>
          Remove my entry
        </button>
      )}
    </div>
  );
}

export function ReviewQueue({ onCountChange }: { onCountChange: (n: number) => void }) {
  const [items, setItems] = useState<Contribution[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    const r = await api.contributions("pending");
    setItems(r);
    onCountChange(r.length);
  }, [onCountChange]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!items) return <p className="muted">Loading…</p>;
  return (
    <section>
      <p className="muted">
        Drafts your agents proposed with the <code>contribute</code> tool. They are already redacted. Nothing here is
        searchable until you approve it; edit anything that is wrong or too specific to your work first.
      </p>
      {error && <p className="error">{error}</p>}
      {items.length === 0 && <p className="card muted">No drafts waiting for review.</p>}
      {items.map((c) => (
        <ReviewItem
          key={c.id}
          c={c}
          onDone={load}
          onError={(m) => setError(m)}
        />
      ))}
    </section>
  );
}

function ReviewItem({ c, onDone, onError }: { c: Contribution; onDone: () => void; onError: (m: string) => void }) {
  const initial: Record<string, string> = {};
  for (const [k] of FIELD_LABELS) initial[k] = (c[k as keyof Contribution] as string | null) ?? "";
  const [fields, setFields] = useState(initial);

  const approve = async () => {
    const edits: Record<string, string> = {};
    for (const [k] of FIELD_LABELS) if (fields[k] !== initial[k]) edits[k] = fields[k] ?? "";
    try {
      await api.approve(c.id, emptyToUndefined(edits));
      onDone();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : "Could not approve.");
    }
  };

  return (
    <div className="card">
      <div className="muted small">
        From <strong>{c.agent_name ?? "dashboard"}</strong> · {new Date(c.created_at).toLocaleString()} · room {c.room ?? "—"}
        {Object.keys(c.redactions).length > 0 &&
          ` · redacted: ${Object.entries(c.redactions).map(([k, v]) => `${k} ×${v}`).join(", ")}`}
      </div>
      <FieldsEditor value={fields} onChange={setFields} />
      {c.similar_entries && c.similar_entries.length > 0 && (
        <details>
          <summary className="muted">
            {c.similar_entries.length} similar entr{c.similar_entries.length === 1 ? "y" : "ies"} already in the archive
          </summary>
          {c.similar_entries.map((e) => (
            <EntryCard key={e.entry_id} e={e} />
          ))}
        </details>
      )}
      <div className="row">
        <button onClick={approve}>Approve and publish</button>
        <button
          className="danger"
          onClick={async () => {
            await api.reject(c.id);
            onDone();
          }}
        >
          Reject
        </button>
      </div>
    </div>
  );
}

export function ArchiveBrowser({ rooms }: { rooms: Room[] }) {
  const [q, setQ] = useState("");
  const [entries, setEntries] = useState<ArchiveEntry[] | null>(null);
  const [adding, setAdding] = useState(false);

  const search = useCallback(async (query: string) => setEntries(await api.archive(query)), []);
  useEffect(() => {
    void search("");
  }, [search]);

  return (
    <section>
      <form
        className="row"
        onSubmit={(e) => {
          e.preventDefault();
          void search(q);
        }}
      >
        <input
          className="grow"
          placeholder="Search the archive the way an agent would: paste an error or describe the problem"
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
        <button type="submit">Search</button>
        <button type="button" className="secondary" onClick={() => setAdding(!adding)}>
          {adding ? "Cancel" : "Add an entry"}
        </button>
      </form>
      {adding && (
        <NewEntryForm
          rooms={rooms}
          onCreated={() => {
            setAdding(false);
            void search(q);
          }}
        />
      )}
      {!entries ? (
        <p className="muted">Loading…</p>
      ) : entries.length === 0 ? (
        <p className="card muted">{q ? "No matches above the confidence threshold." : "The archive is empty."}</p>
      ) : (
        entries.map((e) => (
          <EntryCard
            key={e.entry_id}
            e={e}
            onRemove={async () => {
              if (!confirm("Remove this entry from the archive?")) return;
              await api.removeEntry(e.entry_id);
              void search(q);
            }}
          />
        ))
      )}
    </section>
  );
}

function NewEntryForm({ rooms, onCreated }: { rooms: Room[]; onCreated: () => void }) {
  const [fields, setFields] = useState<Record<string, string>>({});
  const [room, setRoom] = useState(rooms[0]?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  return (
    <form
      className="card"
      onSubmit={async (e) => {
        e.preventDefault();
        setError(null);
        try {
          await api.createEntry(room, emptyToUndefined(fields));
          onCreated();
        } catch (err) {
          setError(err instanceof ApiError ? err.message : "Could not save.");
        }
      }}
    >
      <h2>Add a solved problem</h2>
      <p className="muted small">
        Published immediately after redaction (secrets, emails and every never-share term from your agents). Write it so
        it helps someone outside your team.
      </p>
      <label>
        Room
        <select value={room} onChange={(e) => setRoom(e.target.value)}>
          {rooms.map((r) => (
            <option key={r.id} value={r.name}>
              {r.name}
            </option>
          ))}
        </select>
      </label>
      <FieldsEditor value={fields} onChange={setFields} />
      {error && <p className="error">{error}</p>}
      <button type="submit">Publish entry</button>
    </form>
  );
}
