import Link from "next/link";
import { type Item, type Review } from "@/lib/api";
import { serverApi } from "@/lib/server-api";
import { RatingStars } from "@/components/RatingStars";
import { ReviewCard } from "@/components/ReviewCard";
import { DigestCard } from "@/components/DigestCard";
import { MapCard } from "@/components/MapCard";
import { SaveToListButton } from "@/components/SaveToListButton";

export const dynamic = "force-dynamic";

export default async function ItemPage({ params }: { params: Promise<{ category: string; slug: string }> }) {
  const { category, slug } = await params;
  const item = await serverApi<Item>(`/items/${category}/${slug}`);
  const reviews = await serverApi<Review[]>(`/items/${item.id}/reviews?sort=top`);
  const s = item.stats;
  const hist = s?.rating_histogram ?? [0, 0, 0, 0, 0];
  const maxBar = Math.max(...hist, 1);
  const hasMap = item.lat != null && item.lng != null;

  return (
    <div className="mx-auto max-w-3xl">
      {/* ---- Hero ---- */}
      <div className="rise relative mb-6 overflow-hidden rounded-2xl border border-line">
        {item.image_url && (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={item.image_url}
              alt=""
              aria-hidden
              className="absolute inset-0 h-full w-full scale-110 object-cover opacity-30 blur-2xl"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-paper/95 via-paper/60 to-transparent" />
          </>
        )}
        <div className="relative flex flex-col gap-5 p-6 sm:flex-row sm:items-end">
          {item.image_url && (
            <div className="stamp-pop w-32 shrink-0 overflow-hidden rounded-xl border border-line shadow-xl sm:w-40">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.image_url} alt={item.name} className="w-full object-cover" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <div className="mb-1 text-xs uppercase tracking-wider text-muted">
              <Link href={`/c/${item.category.slug}`} className="hover:text-accent">
                {item.category.icon} {item.category.name}
              </Link>
              {item.city && (
                <span>
                  {" · "}
                  {item.city}
                  {item.country_code && `, ${item.country_code}`}
                </span>
              )}
            </div>
            <h1 className="mb-2 font-display text-4xl leading-tight" style={{ textWrap: "balance" }}>
              {item.name}
            </h1>
            <div className="flex flex-wrap items-center gap-3">
              {s?.weighted_rating != null && (
                <span className="flex items-baseline gap-2">
                  <span className="font-display text-3xl tabular-nums text-gold">
                    {s.weighted_rating.toFixed(1)}
                  </span>
                  <RatingStars rating={s.weighted_rating} />
                  <span className="text-xs text-muted tabular-nums">{s.review_count} reviews</span>
                </span>
              )}
              {Object.entries(item.attributes).map(([k, v]) => (
                <span
                  key={k}
                  className="rounded-full border border-line bg-surface/80 px-2.5 py-0.5 text-xs text-muted backdrop-blur-sm"
                >
                  {String(v)}
                </span>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* ---- Rating breakdown + map ---- */}
      <div className={`rise mb-8 grid gap-4 ${hasMap ? "sm:grid-cols-2" : ""}`} style={{ animationDelay: "80ms" }}>
        <div className="rounded-xl border border-line bg-surface p-5">
          <h2 className="mb-3 text-xs font-semibold uppercase tracking-wider text-muted">
            Rating breakdown
          </h2>
          {[5, 4, 3, 2, 1].map((star) => (
            <div key={star} className="flex items-center gap-2 py-0.5 text-xs tabular-nums">
              <span className="w-3 text-muted">{star}</span>
              <div className="h-2 flex-1 overflow-hidden rounded bg-line">
                <div
                  className="h-full rounded bg-gold transition-[width] duration-700"
                  style={{ width: `${(hist[star - 1] / maxBar) * 100}%` }}
                />
              </div>
              <span className="w-6 text-right text-muted">{hist[star - 1]}</span>
            </div>
          ))}
          <p className="mt-3 text-[11px] leading-relaxed text-muted">
            Trust-weighted rating — resistant to fake reviews and tiny samples. Raw average:{" "}
            {s?.avg_rating ?? "—"}.
          </p>
        </div>
        {hasMap && <MapCard lat={item.lat!} lng={item.lng!} name={item.name} />}
      </div>

      {item.description && <p className="mb-6 text-muted">{item.description}</p>}

      <DigestCard itemId={item.id} />

      {/* ---- Reviews ---- */}
      <div className="mb-4 flex items-center justify-between">
        <h2 className="font-display text-2xl">Reviews</h2>
        <div className="flex items-center gap-2">
          <SaveToListButton itemId={item.id} />
          <Link
            href={`/review/new?item=${item.id}&name=${encodeURIComponent(item.name)}`}
            className="press rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-paper hover:opacity-90"
          >
            Write a review
          </Link>
        </div>
      </div>
      <div className="flex flex-col gap-4">
        {reviews.length === 0 && (
          <p className="rounded-xl border border-line bg-surface p-6 text-center text-sm text-muted">
            No reviews yet. Stamp it first.
          </p>
        )}
        {reviews.map((r, i) => (
          <ReviewCard key={r.id} review={r} showItem={false} delay={120 + i * 70} />
        ))}
      </div>
    </div>
  );
}
