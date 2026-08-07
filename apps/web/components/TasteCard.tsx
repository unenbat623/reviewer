"use client";

import { useEffect, useState } from "react";
import { API_URL, authHeaders } from "@/lib/api";

type Taste = {
  categories: { slug: string; name: string; icon: string | null; count: number; avg_rating: number }[];
  top_moods: string[];
  generosity: number;
  total_reviews: number;
  spend: Record<string, number>;
};

export function TasteCard() {
  const [taste, setTaste] = useState<Taste | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/me/taste`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then(setTaste)
      .catch(() => {});
  }, []);

  if (!taste || taste.total_reviews === 0) return null;
  const maxCount = Math.max(...taste.categories.map((c) => c.count), 1);

  return (
    <div className="rise mb-8 rounded-xl border border-line bg-surface p-5" style={{ animationDelay: "100ms" }}>
      <h2 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Taste profile</h2>
      <p className="mb-4 text-sm text-muted">
        You rate{" "}
        <span className="font-medium text-ink">
          {taste.generosity >= 0.3 ? "generously" : taste.generosity <= -0.3 ? "critically" : "evenly"}
        </span>
        {taste.top_moods.length > 0 && (
          <> · common moods: <span className="text-accent">{taste.top_moods.join(", ")}</span></>
        )}
        {Object.entries(taste.spend).map(([cur, amt]) => (
          <span key={cur}> · spent <span className="tabular-nums text-gold">{amt.toLocaleString()} {cur}</span></span>
        ))}
      </p>
      <div className="flex flex-col gap-1.5">
        {taste.categories.slice(0, 6).map((c) => (
          <div key={c.slug} className="flex items-center gap-2 text-sm">
            <span className="w-28 shrink-0 truncate text-muted">{c.icon} {c.name}</span>
            <div className="h-2 flex-1 overflow-hidden rounded bg-line">
              <div
                className="h-full rounded bg-accent transition-[width] duration-700"
                style={{ width: `${(c.count / maxCount) * 100}%` }}
              />
            </div>
            <span className="w-20 shrink-0 text-right text-xs text-muted tabular-nums">
              {c.count} · ★{c.avg_rating.toFixed(1)}
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}
