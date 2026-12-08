import { CheckIcon, ChevronDownIcon, InboxIcon, ShieldCheckIcon, XIcon } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { IconTile, notify, redactionSummary, timeAgo } from "@/components/common";
import { ShineBorder } from "@/components/ui/shine-border";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";
import { Skeleton } from "@/components/ui/skeleton";
import { Spinner } from "@/components/ui/spinner";
import { Textarea } from "@/components/ui/textarea";
import type { ArchiveEntry, Contribution, EntryFields, Room } from "./api";
import { api, ApiError } from "./api";

const FIELDS: Array<{ key: keyof EntryFields; label: string; hint?: string; rows: number; wide?: boolean }> = [
  { key: "title", label: "Title", hint: "The problem in one line someone would search for.", rows: 1, wide: true },
  { key: "error_text", label: "Exact error or symptom", rows: 3, wide: true },
  { key: "environment", label: "Environment", hint: "Versions and platform.", rows: 1, wide: true },
  { key: "fix", label: "Fix", hint: "Commands or a minimal change.", rows: 5, wide: true },
  { key: "root_cause", label: "Root cause", rows: 3 },
  { key: "verification", label: "How to verify", rows: 3 },
  { key: "didnt_work", label: "What did not work", rows: 3, wide: true },
];

function emptyToUndefined(f: Record<string, string>): EntryFields {
  const out: Record<string, string | undefined> = {};
  for (const [k, v] of Object.entries(f)) out[k] = v.trim() === "" ? undefined : v;
  return out as unknown as EntryFields;
}

function FieldsEditor({
  id,
  value,
  onChange,
}: {
  id: string;
  value: Record<string, string>;
  onChange: (v: Record<string, string>) => void;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {FIELDS.map(({ key, label, hint, rows, wide }) => (
        <Field key={key} className={wide ? "md:col-span-2" : ""}>
          <FieldLabel htmlFor={`${id}-${key}`}>{label}</FieldLabel>
          {rows === 1 ? (
            <Input id={`${id}-${key}`} value={value[key] ?? ""} onChange={(e) => onChange({ ...value, [key]: e.target.value })} />
          ) : (
            <Textarea
              id={`${id}-${key}`}
              rows={rows}
              className={key === "error_text" ? "font-mono text-xs" : ""}
              value={value[key] ?? ""}
              onChange={(e) => onChange({ ...value, [key]: e.target.value })}
            />
          )}
          {hint && <FieldDescription>{hint}</FieldDescription>}
        </Field>
      ))}
    </div>
  );
}

function SimilarEntry({ e }: { e: ArchiveEntry }) {
  return (
    <div className="rounded-lg border bg-muted/30 p-3 text-sm">
      <div className="flex items-start justify-between gap-2">
        <span className="font-medium">{e.question_summary}</span>
        {e.confidence !== undefined && <Badge variant="outline">{Math.round(e.confidence * 100)}% match</Badge>}
      </div>
      <p className="mt-1 line-clamp-3 whitespace-pre-wrap text-muted-foreground">{e.answer_body}</p>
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

  return (
    <div className="grid gap-6">
      <div className="flex items-center gap-3">
        <IconTile className="bg-brand">
          <InboxIcon />
        </IconTile>
        <div>
          <h1 className="font-heading text-2xl font-semibold tracking-tight">Review queue</h1>
          <p className="max-w-3xl text-sm text-muted-foreground">
            Drafts your agents proposed with the <code>contribute</code> tool. They are already redacted. Nothing here
            is searchable until you approve it; fix anything that is wrong or too specific to your work first.
          </p>
        </div>
      </div>
      {error && <FieldError>{error}</FieldError>}
      {items === null ? (
        <Skeleton className="h-64" />
      ) : items.length === 0 ? (
        <Empty className="border">
          <EmptyHeader>
            <EmptyMedia variant="icon">
              <InboxIcon />
            </EmptyMedia>
            <EmptyTitle>All caught up</EmptyTitle>
            <EmptyDescription>No drafts waiting for review.</EmptyDescription>
          </EmptyHeader>
        </Empty>
      ) : (
        items.map((c) => <ReviewItem key={c.id} c={c} onDone={load} onError={setError} />)
      )}
    </div>
  );
}

function ReviewItem({ c, onDone, onError }: { c: Contribution; onDone: () => void; onError: (m: string) => void }) {
  const initial: Record<string, string> = {};
  for (const { key } of FIELDS) initial[key] = (c[key as keyof Contribution] as string | null) ?? "";
  const [fields, setFields] = useState(initial);
  const [busy, setBusy] = useState<"approve" | "reject" | null>(null);
  const red = redactionSummary(c.redactions);

  const act = async (kind: "approve" | "reject") => {
    setBusy(kind);
    try {
      if (kind === "approve") {
        const edits: Record<string, string> = {};
        for (const { key } of FIELDS) if (fields[key] !== initial[key]) edits[key] = fields[key] ?? "";
        await api.approve(c.id, emptyToUndefined(edits));
        notify.success("Published to the Cafe", fields.title);
      } else {
        await api.reject(c.id);
        notify.info("Draft rejected", "It will never be searchable.");
      }
      onDone();
    } catch (err) {
      onError(err instanceof ApiError ? err.message : `Could not ${kind}.`);
      setBusy(null);
    }
  };

  return (
    <Card className="relative">
      <ShineBorder borderWidth={1.5} duration={12} shineColor={["var(--brand-1)", "var(--brand-2)", "var(--brand-3)"]} />
      <CardHeader>
        <CardTitle className="text-base">{c.title}</CardTitle>
        <CardDescription className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span>
            From <span className="font-medium text-foreground">{c.agent_name ?? "dashboard"}</span>
          </span>
          <span title={new Date(c.created_at).toLocaleString()}>{timeAgo(c.created_at)}</span>
          {c.room && <Badge variant="outline">{c.room}</Badge>}
          {red ? (
            <Badge variant="secondary">
              <ShieldCheckIcon /> Redacted: {red}
            </Badge>
          ) : (
            <span>Nothing redacted</span>
          )}
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4">
        <FieldsEditor id={c.id} value={fields} onChange={setFields} />
        {c.similar_entries && c.similar_entries.length > 0 && (
          <Collapsible>
            <CollapsibleTrigger render={<Button variant="ghost" size="sm" className="-ml-2" />}>
              <ChevronDownIcon data-icon="inline-start" />
              {c.similar_entries.length} similar entr{c.similar_entries.length === 1 ? "y" : "ies"} already in the Cafe
            </CollapsibleTrigger>
            <CollapsibleContent className="mt-2 grid gap-2">
              {c.similar_entries.map((e) => (
                <SimilarEntry key={e.entry_id} e={e} />
              ))}
            </CollapsibleContent>
          </Collapsible>
        )}
      </CardContent>
      <CardFooter className="gap-2">
        <Button onClick={() => act("approve")} disabled={busy !== null} className="bg-brand text-white hover:opacity-90">
          {busy === "approve" ? <Spinner data-icon="inline-start" /> : <CheckIcon data-icon="inline-start" />}
          Approve and publish
        </Button>
        <Button variant="destructive" onClick={() => act("reject")} disabled={busy !== null}>
          {busy === "reject" ? <Spinner data-icon="inline-start" /> : <XIcon data-icon="inline-start" />}
          Reject
        </Button>
      </CardFooter>
    </Card>
  );
}

export function NewEntryForm({ rooms, onCreated, onCancel }: { rooms: Room[]; onCreated: () => void; onCancel: () => void }) {
  const [fields, setFields] = useState<Record<string, string>>({});
  const [room, setRoom] = useState(rooms[0]?.name ?? "");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Card>
      <CardHeader>
        <CardTitle>Share a fix</CardTitle>
        <CardDescription>
          Published immediately after redaction (secrets, emails and every never-share term from your agents). Write it
          so it helps someone outside your team.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <form
          id="new-entry"
          onSubmit={async (e) => {
            e.preventDefault();
            setError(null);
            setBusy(true);
            try {
              await api.createEntry(room, emptyToUndefined(fields));
              notify.success("Published to the Cafe", fields.title);
              onCreated();
            } catch (err) {
              setError(err instanceof ApiError ? err.message : "Could not save.");
            } finally {
              setBusy(false);
            }
          }}
        >
          <FieldGroup>
            <Field className="max-w-xs">
              <FieldLabel htmlFor="new-entry-room">Room</FieldLabel>
              <NativeSelect id="new-entry-room" className="w-full" value={room} onChange={(e) => setRoom(e.target.value)}>
                {rooms.map((r) => (
                  <NativeSelectOption key={r.id} value={r.name}>
                    {r.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
            <FieldsEditor id="new-entry" value={fields} onChange={setFields} />
            {error && <FieldError>{error}</FieldError>}
          </FieldGroup>
        </form>
      </CardContent>
      <CardFooter className="gap-2">
        <Button type="submit" form="new-entry" disabled={busy}>
          {busy && <Spinner data-icon="inline-start" />}
          Publish
        </Button>
        <Button variant="ghost" onClick={onCancel}>
          Cancel
        </Button>
      </CardFooter>
    </Card>
  );
}
