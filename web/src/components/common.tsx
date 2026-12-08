import { CheckIcon, CopyIcon } from "lucide-react";
import { useState } from "react";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { toast } from "@/components/ui/toast";

/** App-wide notifications (rendered by <Toaster> in App). */
export const notify = {
  success: (title: string, description?: string) => toast.add({ title, description, type: "success" }),
  error: (title: string, description?: string) => toast.add({ title, description, type: "error" }),
  info: (title: string, description?: string) => toast.add({ title, description, type: "info" }),
};

export function CopyButton({ text, label = "Copy", size = "xs" }: { text: string; label?: string; size?: "xs" | "sm" }) {
  const [done, setDone] = useState(false);
  return (
    <Button
      type="button"
      variant="ghost"
      size={size}
      onClick={async () => {
        await navigator.clipboard.writeText(text);
        setDone(true);
        notify.success("Copied to clipboard");
        setTimeout(() => setDone(false), 1500);
      }}
    >
      {done ? <CheckIcon data-icon="inline-start" /> : <CopyIcon data-icon="inline-start" />}
      {done ? "Copied" : label}
    </Button>
  );
}

function CodeBox({ value, multiline }: { value: string; multiline?: boolean }) {
  return (
    <pre
      className={`overflow-x-auto rounded-lg border bg-muted/60 px-3 py-2 font-mono text-xs ${multiline ? "" : "whitespace-pre-wrap break-all"}`}
    >
      {value}
    </pre>
  );
}

/** A labelled, copyable value (keys, URLs, config). */
export function CopyField({ label, value, multiline }: { label: string; value: string; multiline?: boolean }) {
  return (
    <div className="grid gap-1.5">
      <div className="flex items-center justify-between">
        <span className="text-sm font-medium">{label}</span>
        <CopyButton text={value} />
      </div>
      <CodeBox value={value} multiline={multiline} />
    </div>
  );
}

/** Tabbed "how to connect" snippets, each with its own copy button. */
export function ConnectSnippet({ items }: { items: Array<{ id: string; label: string; value: string; hint?: string }> }) {
  return (
    <Tabs defaultValue={items[0]?.id} className="gap-0 overflow-hidden rounded-xl border bg-muted/30">
      <div className="flex items-center justify-between border-b px-2">
        <TabsList variant="line" className="h-10">
          {items.map((i) => (
            <TabsTrigger key={i.id} value={i.id}>
              {i.label}
            </TabsTrigger>
          ))}
        </TabsList>
      </div>
      {items.map((i) => (
        <TabsContent key={i.id} value={i.id} className="grid gap-2 p-3">
          <div className="flex items-start justify-between gap-2">
            <p className="text-xs text-muted-foreground">{i.hint}</p>
            <CopyButton text={i.value} />
          </div>
          <CodeBox value={i.value} multiline />
        </TabsContent>
      ))}
    </Tabs>
  );
}

/** Coloured icon tile used in headers and stats. */
export function IconTile({ children, className = "" }: { children: React.ReactNode; className?: string }) {
  return (
    <span className={`flex size-9 shrink-0 items-center justify-center rounded-xl text-white shadow-sm [&_svg]:size-4.5 ${className}`}>
      {children}
    </span>
  );
}

/** Button that asks for confirmation in a dialog before running an action. */
export function ConfirmButton({
  title,
  description,
  confirmLabel,
  onConfirm,
  children,
  variant = "outline",
  size = "default",
  disabled,
  destructive,
}: {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => Promise<unknown>;
  children: React.ReactNode;
  variant?: React.ComponentProps<typeof Button>["variant"];
  size?: React.ComponentProps<typeof Button>["size"];
  disabled?: boolean;
  destructive?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <>
      <Button variant={variant} size={size} disabled={disabled} onClick={() => setOpen(true)}>
        {children}
      </Button>
      <AlertDialog open={open} onOpenChange={setOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{title}</AlertDialogTitle>
            <AlertDialogDescription>{description}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <Button
              variant={destructive ? "destructive" : "default"}
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                try {
                  await onConfirm();
                  setOpen(false);
                } catch {
                  notify.error("Something went wrong", "Please try again.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              {busy && <Spinner data-icon="inline-start" />}
              {confirmLabel}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}

export function timeAgo(iso: string): string {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "just now";
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} d ago`;
  return new Date(iso).toLocaleDateString();
}

export function redactionSummary(r: Record<string, number>): string | null {
  const parts = Object.entries(r).map(([k, v]) => `${k.replace(/_/g, " ")} ×${v}`);
  return parts.length ? parts.join(", ") : null;
}
