"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { API_URL, authHeaders, currentUser, type Item } from "@/lib/api";

type Rec = { item: Item; reason: string; score: number };

export function ForYou() {
  const [recs, setRecs] = useState<Rec[] | null>(null);

  useEffect(() => {
    if (!currentUser()) return;
    fetch(`${API_URL}/me/recommendations`, { headers: authHeaders() })
      .then((r) => (r.ok ? r.json() : null))
      .then(setRecs)
      .catch(() => {});
  }, []);

  if (!recs?.length) return null;

  return (
    <section className="mb-8">
      <h2 className="mb-3 font-display text-xl">For you</h2>
      <div className="flex gap-3 overflow-x-auto pb-2">
        {recs.slice(0, 8).map((r, i) => (
          <Link
            key={r.item.id}
            href={`/i/${r.item.category.slug}/${r.item.slug}`}
            className="rise lift img-zoom group w-40 shrink-0 overflow-hidden rounded-xl border border-line bg-surface"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <span className="relative block aspect-[16/11] overflow-hidden bg-accent-soft">
              {r.item.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={r.item.image_url} alt={r.item.name} loading="lazy"
                  className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center text-3xl">
                  {r.item.category.icon}
                </span>
              )}
              {r.item.stats?.weighted_rating != null && (
                <span className="absolute right-1.5 top-1.5 rounded-full bg-black/55 px-1.5 py-0.5 text-[10px] font-semibold tabular-nums text-white backdrop-blur-sm">
                  ★ {r.item.stats.weighted_rating.toFixed(1)}
                </span>
              )}
            </span>
            <span className="block p-2.5">
              <span className="block truncate text-sm font-medium group-hover:text-accent">
                {r.item.name}
              </span>
              <span className="mt-0.5 block truncate text-[11px] text-accent">{r.reason}</span>
            </span>
          </Link>
        ))}
      </div>
    </section>
  );
}
