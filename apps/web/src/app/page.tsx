"use client";

import { useQuery } from "@tanstack/react-query";

const API = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:8000";

type Agent = {
  id: string;
  name: string;
  description: string;
  declared_purpose: string;
  allowed_tools: string[];
};

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${API}${path}`);
  if (!res.ok) throw new Error(`${path} -> ${res.status}`);
  return res.json() as Promise<T>;
}

export default function Home() {
  const health = useQuery({ queryKey: ["health"], queryFn: () => getJson<{ status: string }>("/health") });
  const agents = useQuery({ queryKey: ["agents"], queryFn: () => getJson<Agent[]>("/agents") });

  return (
    <main className="mx-auto w-full max-w-3xl p-8">
      <h1 className="text-2xl font-semibold">Agent Inspection Shop</h1>
      <p className="mt-1 text-sm text-zinc-500">
        API: {health.isPending ? "checking…" : health.isError ? "unreachable" : health.data.status}
      </p>
      <h2 className="mt-8 text-lg font-medium">Agents</h2>
      {agents.isPending && <p>Loading…</p>}
      {agents.isError && <p className="text-red-600">Could not load agents.</p>}
      {agents.data?.length === 0 && <p className="text-zinc-500">No agents yet.</p>}
      <ul className="mt-2 space-y-2">
        {agents.data?.map((a) => (
          <li key={a.id} className="rounded border p-3">
            <div className="font-medium">{a.name}</div>
            <div className="text-sm text-zinc-500">{a.declared_purpose}</div>
          </li>
        ))}
      </ul>
    </main>
  );
}
