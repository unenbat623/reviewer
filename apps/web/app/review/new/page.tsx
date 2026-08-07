"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useState } from "react";
import { API_URL, api, authHeaders, type Item } from "@/lib/api";
import { RatingInput } from "@/components/RatingStars";

function Composer() {
  const router = useRouter();
  const sp = useSearchParams();
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Item[]>([]);
  const [picked, setPicked] = useState<{ id: string; name: string } | null>(
    sp.get("item") ? { id: sp.get("item")!, name: sp.get("name") ?? "Selected item" } : null
  );
  const [rating, setRating] = useState(0);
  const [form, setForm] = useState({
    title: "", body: "", pros: "", cons: "", mood: "",
    experienced_on: "", visibility: "public", would_recommend: true,
  });
  const [photos, setPhotos] = useState<string[]>([]);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function uploadPhotos(files: FileList | null) {
    if (!files?.length) return;
    setUploading(true);
    setError(null);
    try {
      for (const file of Array.from(files).slice(0, 6 - photos.length)) {
        const fd = new FormData();
        fd.append("file", file);
        const res = await fetch(`${API_URL}/media`, {
          method: "POST",
          headers: authHeaders(),
          body: fd,
        });
        if (res.status === 401) return void (location.href = "/login");
        const data = await res.json();
        if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Upload failed");
        setPhotos((p) => [...p, data.url]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Upload failed");
    } finally {
      setUploading(false);
    }
  }

  useEffect(() => {
    if (query.length < 2) return setResults([]);
    const t = setTimeout(() => {
      api<Item[]>(`/items?q=${encodeURIComponent(query)}&limit=8`).then(setResults).catch(() => {});
    }, 250);
    return () => clearTimeout(t);
  }, [query]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!picked || rating === 0) return setError("Pick an item and a star rating.");
    setBusy(true);
    setError(null);
    try {
      const res = await fetch(`${API_URL}/reviews`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders() },
        body: JSON.stringify({
          item_id: picked.id,
          rating,
          title: form.title || null,
          body: form.body || null,
          pros: form.pros ? form.pros.split(",").map((s) => s.trim()).filter(Boolean) : [],
          cons: form.cons ? form.cons.split(",").map((s) => s.trim()).filter(Boolean) : [],
          mood: form.mood || null,
          experienced_on: form.experienced_on || null,
          visibility: form.visibility,
          would_recommend: form.would_recommend,
          photos,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Failed — are you signed in?");
      router.push("/");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  const input = "rounded-lg border border-line bg-paper px-3 py-2 text-sm";

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-1 font-display text-3xl">Stamp your passport</h1>
      <p className="mb-6 text-sm text-muted">Only the rating is required — everything else is optional.</p>
      <form onSubmit={submit} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
        {picked ? (
          <div className="flex items-center justify-between rounded-lg bg-accent-soft px-3 py-2 text-sm">
            <span className="font-medium text-accent">{picked.name}</span>
            <button type="button" className="text-xs text-muted hover:text-danger" onClick={() => setPicked(null)}>
              change
            </button>
          </div>
        ) : (
          <div className="relative">
            <input
              className={`${input} w-full`}
              placeholder="Search anything — a film, restaurant, game, place…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {results.length > 0 && (
              <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded-lg border border-line bg-surface shadow-lg">
                {results.map((it) => (
                  <li key={it.id}>
                    <button
                      type="button"
                      className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-accent-soft"
                      onClick={() => { setPicked({ id: it.id, name: it.name }); setResults([]); setQuery(""); }}
                    >
                      <span>{it.category.icon}</span> {it.name}
                      {it.city && <span className="text-xs text-muted">· {it.city}</span>}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        <RatingInput value={rating} onChange={setRating} />
        <input className={input} placeholder="Title" value={form.title}
          onChange={(e) => setForm({ ...form, title: e.target.value })} />
        <textarea className={`${input} min-h-28`} placeholder="Your experience…"
          value={form.body} onChange={(e) => setForm({ ...form, body: e.target.value })} />
        <div className="grid grid-cols-2 gap-3">
          <input className={input} placeholder="Pros (comma separated)" value={form.pros}
            onChange={(e) => setForm({ ...form, pros: e.target.value })} />
          <input className={input} placeholder="Cons (comma separated)" value={form.cons}
            onChange={(e) => setForm({ ...form, cons: e.target.value })} />
          <input className={input} placeholder="Mood (e.g. cozy, hyped)" value={form.mood}
            onChange={(e) => setForm({ ...form, mood: e.target.value })} />
          <input type="date" className={input} value={form.experienced_on}
            onChange={(e) => setForm({ ...form, experienced_on: e.target.value })} />
        </div>
        <div>
          <div className="flex flex-wrap gap-2">
            {photos.map((url) => (
              <span key={url} className="stamp-pop relative block h-20 w-20 overflow-hidden rounded-lg border border-line">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={url} alt="" className="h-full w-full object-cover" />
                <button
                  type="button"
                  aria-label="Remove photo"
                  onClick={() => setPhotos((p) => p.filter((u) => u !== url))}
                  className="absolute right-0.5 top-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-black/60 text-xs text-white hover:bg-danger"
                >
                  ×
                </button>
              </span>
            ))}
            {photos.length < 6 && (
              <label className="press flex h-20 w-20 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border border-dashed border-line text-muted transition-colors hover:border-accent hover:text-accent">
                <span className="text-xl">{uploading ? "…" : "📷"}</span>
                <span className="text-[10px]">{uploading ? "uploading" : "add photo"}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp,image/gif"
                  multiple
                  className="hidden"
                  onChange={(e) => uploadPhotos(e.target.files)}
                />
              </label>
            )}
          </div>
        </div>
        <div className="flex items-center gap-4 text-sm">
          <label className="flex items-center gap-2">
            <input type="checkbox" checked={form.would_recommend}
              onChange={(e) => setForm({ ...form, would_recommend: e.target.checked })} />
            Would recommend
          </label>
          <select className={input} value={form.visibility}
            onChange={(e) => setForm({ ...form, visibility: e.target.value })}>
            <option value="public">Public</option>
            <option value="friends">Friends</option>
            <option value="private">Private</option>
          </select>
        </div>
        {error && <p className="text-sm text-danger">{error}</p>}
        <button disabled={busy}
          className="rounded-lg bg-accent py-2.5 text-sm font-medium text-paper hover:opacity-90 disabled:opacity-50">
          {busy ? "…" : "Publish review"}
        </button>
      </form>
    </div>
  );
}

export default function NewReviewPage() {
  return (
    <Suspense>
      <Composer />
    </Suspense>
  );
}
