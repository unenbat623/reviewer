"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { API_URL, authHeaders, type Collection } from "@/lib/api";

export default function MyListsPage() {
  const [lists, setLists] = useState<Collection[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [form, setForm] = useState({ title: "", kind: "collection", visibility: "public" });

  function load() {
    fetch(`${API_URL}/me/collections`, { headers: authHeaders() })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 401 ? "Sign in to see your lists." : "Failed to load");
        setLists(await r.json());
      })
      .catch((e) => setError(e.message));
  }
  useEffect(load, []);

  async function create(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API_URL}/collections`, {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify(form),
    });
    if (res.ok) {
      setForm({ ...form, title: "" });
      load();
    }
  }

  if (error)
    return (
      <p className="text-center text-sm text-muted">
        {error} <Link href="/login" className="text-accent underline">Sign in</Link>
      </p>
    );

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-1 font-display text-3xl">Lists</h1>
      <p className="mb-6 text-sm text-muted">Collections you curate and bucket lists you're working through.</p>

      <form onSubmit={create} className="mb-8 flex flex-wrap gap-2 rounded-xl border border-line bg-surface p-4">
        <input
          className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 py-2 text-sm"
          placeholder="New list title…"
          value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })}
          required
        />
        <select
          className="rounded-lg border border-line bg-paper px-2 py-2 text-sm"
          value={form.kind}
          onChange={(e) => setForm({ ...form, kind: e.target.value })}
        >
          <option value="collection">Collection</option>
          <option value="bucket_list">Bucket list</option>
        </select>
        <select
          className="rounded-lg border border-line bg-paper px-2 py-2 text-sm"
          value={form.visibility}
          onChange={(e) => setForm({ ...form, visibility: e.target.value })}
        >
          <option value="public">Public</option>
          <option value="private">Private</option>
        </select>
        <button className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-paper hover:opacity-90">
          Create
        </button>
      </form>

      <div className="grid gap-3 sm:grid-cols-2">
        {lists?.map((c) => (
          <Link
            key={c.id}
            href={`/list/${c.id}`}
            className="rounded-xl border border-line bg-surface p-4 hover:border-accent"
          >
            <div className="mb-1 text-xs uppercase tracking-wide text-muted">
              {c.kind === "bucket_list" ? "🎯 Bucket list" : "📌 Collection"} · {c.visibility}
            </div>
            <h2 className="font-display text-lg">{c.title}</h2>
            <div className="mt-2 text-sm text-muted tabular-nums">
              {c.kind === "bucket_list" ? `${c.done_count}/${c.entry_count} done` : `${c.entry_count} items`}
            </div>
            {c.kind === "bucket_list" && c.entry_count > 0 && (
              <div className="mt-2 h-1.5 overflow-hidden rounded bg-line">
                <div
                  className="h-full bg-accent"
                  style={{ width: `${(c.done_count / c.entry_count) * 100}%` }}
                />
              </div>
            )}
          </Link>
        ))}
        {lists?.length === 0 && (
          <p className="col-span-full rounded-xl border border-line bg-surface p-6 text-center text-sm text-muted">
            No lists yet — create your first above.
          </p>
        )}
      </div>
    </div>
  );
}
