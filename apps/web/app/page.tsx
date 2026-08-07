import { api, type Item, type Review } from "@/lib/api";
import { ForYou } from "@/components/ForYou";
import { Hero } from "@/components/Hero";
import { ReviewCard } from "@/components/ReviewCard";

export default async function FeedPage() {
  let reviews: Review[] = [];
  let top: Item[] = [];
  let error: string | null = null;
  try {
    [reviews, top] = await Promise.all([
      api<Review[]>("/feed"),
      api<Item[]>("/items?sort=top&limit=6"),
    ]);
  } catch {
    error = "API is not reachable — start the backend with: cd backend && uv run uvicorn app.main:app";
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Hero items={top} />
      <ForYou />
      <h1 className="mb-1 font-display text-3xl">Latest reviews</h1>
      <p className="mb-6 text-sm text-muted">What people are experiencing right now.</p>
      {error && (
        <div className="rounded-xl border border-danger/40 bg-surface p-4 text-sm text-danger">{error}</div>
      )}
      <div className="flex flex-col gap-4">
        {reviews.map((r, i) => (
          <ReviewCard key={r.id} review={r} delay={i * 60} />
        ))}
      </div>
    </div>
  );
}
