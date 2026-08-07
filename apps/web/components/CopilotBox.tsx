"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { API_URL, authHeaders, currentUser, type Item } from "@/lib/api";

/* Renders the answer's markdown links [Name](/i/cat/slug) as real links; everything else as text. */
function AnswerText({ text }: { text: string }) {
  const parts = text.split(/(\[[^\]]+\]\(\/i\/[^)]+\))/g);
  return (
    <p className="whitespace-pre-wrap text-sm leading-relaxed">
      {parts.map((part, i) => {
        const m = part.match(/^\[([^\]]+)\]\((\/i\/[^)]+)\)$/);
        if (m)
          return (
            <Link key={i} href={m[2]} className="font-medium text-accent hover:underline">
              {m[1]}
            </Link>
          );
        return <span key={i}>{part}</span>;
      })}
    </p>
  );
}

export function CopilotBox() {
  const [enabled, setEnabled] = useState(false);
  const [question, setQuestion] = useState("");
  const [busy, setBusy] = useState(false);
  const [answer, setAnswer] = useState<string | null>(null);
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/auth/config`)
      .then((r) => r.json())
      .then((c) => setEnabled(Boolean(c.copilot)))
      .catch(() => {});
  }, []);

  if (!enabled) return null;

  async function ask(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser()) return void (location.href = "/login");
    setBusy(true);
    setError(null);
    setAnswer(null);
    try {
      const res = await fetch(`${API_URL}/copilot/query`, {
        method: "POST",
        headers: { "content-type": "application/json", ...authHeaders() },
        body: JSON.stringify({ question }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(typeof data.detail === "string" ? data.detail : "Copilot failed");
      setAnswer(data.answer);
      setItems(data.items ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Copilot failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mb-8 rounded-2xl border border-accent/30 bg-accent-soft/40 p-4">
      <form onSubmit={ask} className="flex gap-2">
        <input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          placeholder='Ask Copilot — "миний 2025 онд үзсэн кинонууд", "best ramen in Tokyo"…'
          className="min-w-0 flex-1 rounded-full border border-line bg-surface px-4 py-2.5 text-sm outline-none transition-colors focus:border-accent"
          required
          maxLength={1000}
        />
        <button
          disabled={busy}
          className="press rounded-full bg-accent px-5 py-2.5 text-sm font-semibold text-paper hover:opacity-90 disabled:opacity-50"
        >
          {busy ? "Thinking…" : "✦ Ask"}
        </button>
      </form>
      {error && <p className="mt-3 text-sm text-danger">{error}</p>}
      {answer && (
        <div className="rise mt-4 rounded-xl border border-line bg-surface p-4">
          <AnswerText text={answer} />
          {items.length > 0 && (
            <div className="mt-3 flex flex-wrap gap-1.5">
              {items.map((it) => (
                <Link
                  key={it.id}
                  href={`/i/${it.category.slug}/${it.slug}`}
                  className="rounded-full border border-line bg-paper px-2.5 py-1 text-xs transition-colors hover:border-accent hover:text-accent"
                >
                  {it.category.icon} {it.name}
                  {it.stats?.weighted_rating != null && (
                    <span className="ml-1 text-gold tabular-nums">★{it.stats.weighted_rating.toFixed(1)}</span>
                  )}
                </Link>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
