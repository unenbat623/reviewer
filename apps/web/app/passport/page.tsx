"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { API_URL, authHeaders, type Review } from "@/lib/api";
import { RatingStars } from "@/components/RatingStars";
import { TasteCard } from "@/components/TasteCard";
import { PageSkeleton } from "@/components/Skeleton";

export default function PassportPage() {
  const [reviews, setReviews] = useState<Review[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/me/passport`, { headers: authHeaders() })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 401 ? "Sign in to see your passport." : "Failed to load");
        setReviews(await r.json());
      })
      .catch((e) => setError(e.message));
  }, []);

  if (error)
    return (
      <p className="text-center text-sm text-muted">
        {error}{" "}
        <Link href="/login" className="text-accent underline">Sign in</Link>
      </p>
    );
  if (!reviews) return <PageSkeleton />;

  const categories = new Map<string, { icon: string | null; name: string; count: number }>();
  for (const r of reviews) {
    const c = r.item.category;
    const cur = categories.get(c.slug) ?? { icon: c.icon, name: c.name, count: 0 };
    cur.count += 1;
    categories.set(c.slug, cur);
  }
  const avg = reviews.length
    ? (reviews.reduce((s, r) => s + r.rating, 0) / reviews.length).toFixed(1)
    : "—";
  const countries = new Set(
    reviews.map((r) => r.item.country_code).filter(Boolean)
  );

  const visible = filter ? reviews.filter((r) => r.item.category.slug === filter) : reviews;
  const byYear = new Map<string, Review[]>();
  for (const r of visible) {
    const year = (r.experienced_on ?? r.created_at).slice(0, 4);
    byYear.set(year, [...(byYear.get(year) ?? []), r]);
  }

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h1 className="mb-1 font-display text-3xl">Life Passport</h1>
          <p className="text-sm text-muted">Everything you've experienced, stamped in one place.</p>
        </div>
        <div className="flex gap-2 text-sm">
          <Link href="/map" className="press rounded-full border border-line bg-surface px-3 py-1.5 hover:border-accent hover:text-accent">
            🗺️ Map
          </Link>
          <Link href="/import" className="press rounded-full border border-line bg-surface px-3 py-1.5 hover:border-accent hover:text-accent">
            ⤵ Import history
          </Link>
        </div>
      </div>

      {/* stat tiles */}
      <div className="rise mb-6 grid grid-cols-3 gap-3">
        {[
          { label: "experiences", value: String(reviews.length) },
          { label: "avg rating", value: `★ ${avg}` },
          { label: "countries", value: String(countries.size) },
        ].map((t, i) => (
          <div
            key={t.label}
            className="rounded-xl border border-line bg-surface p-4 text-center"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <div className="font-display text-2xl tabular-nums text-accent">{t.value}</div>
            <div className="text-[11px] uppercase tracking-wider text-muted">{t.label}</div>
          </div>
        ))}
      </div>

      <TasteCard />

      {/* category filter chips */}
      <div className="mb-8 flex flex-wrap gap-1.5">
        <button
          onClick={() => setFilter(null)}
          className={`press rounded-full border px-3 py-1 text-xs transition-colors ${
            filter === null ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:border-accent"
          }`}
        >
          All
        </button>
        {[...categories.entries()].map(([slug, c]) => (
          <button
            key={slug}
            onClick={() => setFilter(filter === slug ? null : slug)}
            className={`press rounded-full border px-3 py-1 text-xs tabular-nums transition-colors ${
              filter === slug ? "border-accent bg-accent-soft text-accent" : "border-line text-muted hover:border-accent"
            }`}
          >
            {c.icon} {c.name} · {c.count}
          </button>
        ))}
      </div>

      {[...byYear.entries()].map(([year, rs]) => (
        <section key={year} className="relative mb-8 pl-6">
          <span className="absolute bottom-1 left-[7px] top-9 w-px bg-line" aria-hidden />
          <h2 className="mb-3 flex items-center gap-3 font-display text-2xl text-accent">
            <span className="relative -left-6 h-3.5 w-3.5 rounded-full border-2 border-accent bg-paper" aria-hidden />
            <span className="-ml-4">{year}</span>
          </h2>
          <ol className="flex flex-col gap-2">
            {rs.map((r, i) => (
              <li
                key={r.id}
                className="rise lift flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2"
                style={{ animationDelay: `${i * 40}ms` }}
              >
                <span className="w-14 shrink-0 text-xs text-muted tabular-nums">
                  {(r.experienced_on ?? r.created_at).slice(5, 10)}
                </span>
                <span className="relative block h-10 w-10 shrink-0 overflow-hidden rounded-md bg-accent-soft">
                  {r.item.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={r.item.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center">{r.item.category.icon}</span>
                  )}
                </span>
                <Link
                  href={`/i/${r.item.category.slug}/${r.item.slug}`}
                  className="min-w-0 flex-1 truncate text-sm font-medium hover:text-accent"
                >
                  {r.item.name}
                </Link>
                <RatingStars rating={r.rating} size="text-xs" />
                {r.visibility !== "public" && (
                  <span className="rounded-full bg-gold-soft px-2 py-0.5 text-[10px] uppercase tracking-wide text-gold">
                    {r.visibility}
                  </span>
                )}
              </li>
            ))}
          </ol>
        </section>
      ))}
    </div>
  );
}
