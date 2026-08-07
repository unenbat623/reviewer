import Link from "next/link";
import type { Item } from "@/lib/api";
import { RatingStars } from "./RatingStars";

export function ItemCard({ item, delay = 0 }: { item: Item; delay?: number }) {
  const s = item.stats;
  return (
    <Link
      href={`/i/${item.category.slug}/${item.slug}`}
      className="rise lift img-zoom group block overflow-hidden rounded-xl border border-line bg-surface hover:border-accent"
      style={{ animationDelay: `${delay}ms` }}
    >
      <div className="relative aspect-[16/10] overflow-hidden bg-accent-soft">
        {item.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={item.image_url}
            alt={item.name}
            loading="lazy"
            className="h-full w-full object-cover"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center text-5xl opacity-60">
            {item.category.icon}
          </div>
        )}
        <div className="absolute inset-x-0 bottom-0 h-16 bg-gradient-to-t from-black/60 to-transparent" />
        <span className="absolute bottom-2 left-3 text-[11px] font-medium uppercase tracking-wider text-white/90">
          {item.category.icon} {item.category.name}
          {item.city && ` · ${item.city}`}
        </span>
        {s?.weighted_rating != null && (
          <span className="absolute right-2 top-2 rounded-full bg-black/55 px-2 py-0.5 text-xs font-semibold tabular-nums text-white backdrop-blur-sm">
            ★ {s.weighted_rating.toFixed(1)}
          </span>
        )}
      </div>
      <div className="p-4">
        <h3 className="font-display text-lg leading-snug transition-colors group-hover:text-accent">
          {item.name}
        </h3>
        <div className="mt-1.5 flex items-center gap-2 text-sm">
          {s?.weighted_rating != null ? (
            <>
              <RatingStars rating={s.weighted_rating} />
              <span className="text-xs text-muted tabular-nums">{s.review_count} reviews</span>
            </>
          ) : (
            <span className="text-xs text-muted">No reviews yet — be first</span>
          )}
        </div>
      </div>
    </Link>
  );
}
