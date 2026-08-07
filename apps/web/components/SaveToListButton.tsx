"use client";

import { useEffect, useRef, useState } from "react";
import { API_URL, authHeaders, type Collection } from "@/lib/api";

export function SaveToListButton({ itemId }: { itemId: string }) {
  const [open, setOpen] = useState(false);
  const [lists, setLists] = useState<Collection[] | null>(null);
  const [newTitle, setNewTitle] = useState("");
  const [message, setMessage] = useState<string | null>(null);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open || lists !== null) return;
    fetch(`${API_URL}/me/collections`, { headers: authHeaders() })
      .then(async (r) => {
        if (r.status === 401) return void (location.href = "/login");
        setLists(await r.json());
      })
      .catch(() => setMessage("Failed to load lists"));
  }, [open, lists]);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, []);

  async function addTo(collectionId: string, title: string) {
    const res = await fetch(`${API_URL}/collections/${collectionId}/items`, {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({ item_id: itemId }),
    });
    setMessage(res.ok ? `Saved to “${title}”` : res.status === 409 ? "Already in that list" : "Failed");
    setOpen(false);
  }

  async function createAndAdd(e: React.FormEvent) {
    e.preventDefault();
    const res = await fetch(`${API_URL}/collections`, {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({ title: newTitle, kind: "bucket_list" }),
    });
    if (!res.ok) return setMessage("Failed to create list");
    const c: Collection = await res.json();
    setNewTitle("");
    await addTo(c.id, c.title);
  }

  return (
    <div className="relative" ref={ref}>
      <button
        onClick={() => setOpen((o) => !o)}
        className="rounded-full border border-line bg-surface px-4 py-1.5 text-sm hover:border-accent hover:text-accent"
      >
        {message ?? "＋ Save to list"}
      </button>
      {open && (
        <div className="absolute right-0 z-10 mt-1 w-64 rounded-lg border border-line bg-surface p-2 shadow-lg">
          {lists === null && <p className="p-2 text-xs text-muted">Loading…</p>}
          {lists?.length === 0 && <p className="p-2 text-xs text-muted">No lists yet — create one:</p>}
          {lists?.map((c) => (
            <button
              key={c.id}
              onClick={() => addTo(c.id, c.title)}
              className="flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-accent-soft"
            >
              <span className="truncate">{c.kind === "bucket_list" ? "🎯" : "📌"} {c.title}</span>
              <span className="text-xs text-muted tabular-nums">{c.entry_count}</span>
            </button>
          ))}
          <form onSubmit={createAndAdd} className="mt-1 flex gap-1 border-t border-line pt-2">
            <input
              className="min-w-0 flex-1 rounded border border-line bg-paper px-2 py-1 text-sm"
              placeholder="New list…"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              required
            />
            <button className="rounded bg-accent px-2 text-sm text-paper">Add</button>
          </form>
        </div>
      )}
    </div>
  );
}
