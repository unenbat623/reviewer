import Link from "next/link";
import { type Category, type Item } from "@/lib/api";
import { serverApi } from "@/lib/server-api";
import { RatingStars } from "@/components/RatingStars";

const SHELF_CATEGORIES = ["movies", "anime", "games", "restaurants", "travel", "books"];

function ShelfCard({ item, delay }: { item: Item; delay: number }) {
  return (
    <Link
      href={`/i/${item.category.slug}/${item.slug}`}
      className="rise lift img-zoom group w-40 shrink-0 overflow-hidden rounded-xl border border-line bg-surface"
      style={{ animationDelay: `${delay}ms` }}
    >
      <span className="relative block aspect-[3/4] overflow-hidden bg-accent-soft">
        {item.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.image_url} alt={item.name} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-4xl opacity-60">
            {item.category.icon}
          </span>
        )}
        <span className="absolute inset-x-0 bottom-0 h-14 bg-gradient-to-t from-black/70 to-transparent" />
        {item.stats?.weighted_rating != null && (
          <span className="absolute bottom-2 left-2.5 text-xs font-bold tabular-nums text-white">
            ★ {item.stats.weighted_rating.toFixed(1)}
          </span>
        )}
      </span>
      <span className="block truncate p-2.5 text-sm font-medium transition-colors group-hover:text-accent">
        {item.name}
      </span>
    </Link>
  );
}

export const dynamic = "force-dynamic";

export default async function DiscoverPage() {
  const [categories, top] = await Promise.all([
    serverApi<Category[]>("/categories"),
    serverApi<Item[]>("/items?sort=top&limit=8"),
  ]);
  const featured = top.find((i) => i.image_url) ?? top[0];
  const shelfCats = categories.filter((c) => SHELF_CATEGORIES.includes(c.slug));
  const shelves = await Promise.all(
    shelfCats.map((c) => serverApi<Item[]>(`/items?category=${c.slug}&sort=top&limit=10`))
  );

  return (
    <div>
      <h1 className="mb-1 font-display text-3xl">Discover</h1>
      <p className="mb-6 text-sm text-muted">What the world rates highest, shelf by shelf.</p>

      {/* category chips */}
      <div className="mb-8 flex gap-2 overflow-x-auto pb-1">
        {categories.map((c, i) => (
          <Link
            key={c.slug}
            href={`/c/${c.slug}`}
            className="rise press shrink-0 rounded-full border border-line bg-surface px-4 py-2 text-sm transition-colors hover:border-accent hover:text-accent"
            style={{ animationDelay: `${i * 35}ms` }}
          >
            {c.icon} {c.name}
          </Link>
        ))}
      </div>

      {/* featured editorial card */}
      {featured && (
        <Link
          href={`/i/${featured.category.slug}/${featured.slug}`}
          className="rise img-zoom group relative mb-10 block overflow-hidden rounded-3xl border border-line"
        >
          <span className="relative block h-64 sm:h-80">
            {featured.image_url && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={featured.image_url} alt="" className="h-full w-full object-cover" />
            )}
            <span className="absolute inset-0 bg-gradient-to-t from-black/85 via-black/30 to-transparent" />
          </span>
          <span className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
            {featured.stats?.weighted_rating != null && (
              <span className="mb-2 inline-flex rotate-[-1.5deg] rounded border border-gold px-2 py-0.5 text-[10px] font-bold uppercase tracking-[0.16em] text-gold">
                #1 on LifeReview
              </span>
            )}
            <span className="block font-display text-3xl text-white sm:text-4xl" style={{ textWrap: "balance" }}>
              {featured.name}
            </span>
            <span className="mt-1.5 flex items-center gap-2 text-sm text-white/85">
              {featured.stats?.weighted_rating != null && (
                <>
                  <span className="font-bold tabular-nums text-gold">
                    {featured.stats.weighted_rating.toFixed(1)}
                  </span>
                  <RatingStars rating={featured.stats.weighted_rating} />
                </>
              )}
              <span className="text-white/60">
                {featured.category.icon} {featured.category.name}
                {featured.city && ` · ${featured.city}`}
              </span>
            </span>
          </span>
        </Link>
      )}

      {/* shelves */}
      {shelfCats.map((cat, si) => {
        const items = shelves[si];
        if (!items?.length) return null;
        return (
          <section key={cat.slug} className="mb-10">
            <div className="mb-3 flex items-baseline justify-between">
              <h2 className="font-display text-xl">
                {cat.icon} Top {cat.name}
              </h2>
              <Link href={`/c/${cat.slug}`} className="text-sm text-accent hover:underline">
                See all →
              </Link>
            </div>
            <div className="flex gap-3 overflow-x-auto pb-2">
              {items.map((item, i) => (
                <ShelfCard key={item.id} item={item} delay={i * 50} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}
