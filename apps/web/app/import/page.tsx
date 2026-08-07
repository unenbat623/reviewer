"use client";

import Link from "next/link";
import { useState } from "react";
import { API_URL, authHeaders } from "@/lib/api";

type Result = { source: string; imported: number; created_items: number; skipped: number };

const SOURCES = [
  { id: "letterboxd", name: "Letterboxd", icon: "🎬", hint: "Settings → Import & Export → Export your data (use ratings.csv or diary.csv)" },
  { id: "goodreads", name: "Goodreads", icon: "📚", hint: "My Books → Import and export → Export library" },
];

export default function ImportPage() {
  const [source, setSource] = useState("letterboxd");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return;
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const fd = new FormData();
      fd.append("source", source);
      fd.append("file", file);
      const res = await fetch(`${API_URL}/imports`, { method: "POST", headers: authHeaders(), body: fd });
      if (res.status === 401) return void (location.href = "/login");
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Import failed");
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Import failed");
    } finally {
      setBusy(false);
    }
  }

  const active = SOURCES.find((s) => s.id === source)!;

  return (
    <div className="mx-auto max-w-md">
      <h1 className="mb-1 font-display text-3xl">Import your history</h1>
      <p className="mb-6 text-sm text-muted">
        Arrive with a full passport — bring your ratings from other platforms.
      </p>

      <form onSubmit={run} className="flex flex-col gap-4 rounded-xl border border-line bg-surface p-5">
        <div className="flex gap-2">
          {SOURCES.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => setSource(s.id)}
              className={`press flex-1 rounded-lg border px-3 py-3 text-sm transition-colors ${
                source === s.id ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:border-accent"
              }`}
            >
              <span className="block text-2xl">{s.icon}</span>
              {s.name}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">{active.hint}</p>
        <label className="press flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-line px-3 py-6 text-sm text-muted transition-colors hover:border-accent hover:text-accent">
          {file ? `📄 ${file.name}` : "Choose CSV file…"}
          <input
            type="file"
            accept=".csv,text/csv"
            className="hidden"
            onChange={(e) => setFile(e.target.files?.[0] ?? null)}
          />
        </label>
        {error && <p className="text-sm text-danger">{error}</p>}
        <button
          disabled={!file || busy}
          className="rounded-lg bg-accent py-2.5 text-sm font-medium text-paper hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "Importing…" : "Import"}
        </button>
      </form>

      {result && (
        <div className="stamp-pop mt-6 rounded-xl border border-accent/40 bg-accent-soft p-5 text-sm">
          <h2 className="mb-2 font-display text-lg text-accent">Passport stamped ✓</h2>
          <ul className="flex flex-col gap-1 tabular-nums">
            <li><b>{result.imported}</b> experiences imported</li>
            <li><b>{result.created_items}</b> new items added to the catalog</li>
            <li className="text-muted">{result.skipped} rows skipped (unrated or already reviewed)</li>
          </ul>
          <Link href="/passport" className="mt-3 inline-block text-accent underline">
            View your passport →
          </Link>
        </div>
      )}
    </div>
  );
}
