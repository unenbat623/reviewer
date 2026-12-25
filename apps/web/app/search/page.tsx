import { type Item, type Review } from "@/lib/api";
import { serverApi } from "@/lib/server-api";
import { CopilotBox } from "@/components/CopilotBox";
import { ItemCard } from "@/components/ItemCard";
import { ReviewCard } from "@/components/ReviewCard";

type SearchResults = { items: Item[]; reviews: Review[] };

export const dynamic = "force-dynamic";

export default async function SearchPage({ searchParams }: { searchParams: Promise<{ q?: string | string[] }> }) {
  const { q } = await searchParams;
  const query = typeof q === "string" ? q.trim() : "";
  const results = query
    ? await serverApi<SearchResults>(`/search?q=${encodeURIComponent(query)}&limit=20`)
    : { items: [], reviews: [] };

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="mb-3 font-display text-3xl">Search</h1>
      <CopilotBox />
      <form action="/search" role="search" className="mb-4">
        <input
          name="q"
          defaultValue={query}
          autoFocus={!query}
          placeholder="Films, places, games, dishes — anything…"
          className="w-full rounded-full border border-line bg-surface px-5 py-3 text-sm outline-none transition-colors focus:border-accent"
        />
      </form>
      <p className="mb-6 text-sm text-muted">
        {query ? (
          <>
            Results for <span className="font-medium text-ink">“{query}”</span> —{" "}
            <span className="tabular-nums">
              {results.items.length} items, {results.reviews.length} reviews
            </span>
          </>
        ) : (
          "Type something in the search bar above."
        )}
      </p>

      {results.items.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-3 font-display text-xl">Items</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {results.items.map((item, i) => (
              <ItemCard key={item.id} item={item} delay={i * 60} />
            ))}
          </div>
        </section>
      )}

      {results.reviews.length > 0 && (
        <section>
          <h2 className="mb-3 font-display text-xl">Reviews mentioning it</h2>
          <div className="flex flex-col gap-4">
            {results.reviews.map((r, i) => (
              <ReviewCard key={r.id} review={r} delay={i * 60} />
            ))}
          </div>
        </section>
      )}

      {query && results.items.length === 0 && results.reviews.length === 0 && (
        <p className="rounded-xl border border-line bg-surface p-8 text-center text-sm text-muted">
          Nothing found. Try another spelling — or be the one who adds it.
        </p>
      )}
    </div>
  );
}
