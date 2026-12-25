import Link from "next/link";
import { type Item, type Review } from "@/lib/api";
import { serverApi } from "@/lib/server-api";
import { ForYou } from "@/components/ForYou";
import { Hero } from "@/components/Hero";
import { ReviewCard } from "@/components/ReviewCard";

export const dynamic = "force-dynamic";

export default async function FeedPage() {
  let reviews: Review[] = [];
  let top: Item[] = [];
  let error: string | null = null;
  try {
    [reviews, top] = await Promise.all([
      serverApi<Review[]>("/feed"),
      serverApi<Item[]>("/items?sort=top&limit=6"),
    ]);
  } catch {
    error = "Reviews could not be loaded. Try again in a moment.";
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
      {!error && reviews.length === 0 && (
        <p className="rounded-xl border border-line bg-surface p-6 text-center text-sm text-muted">
          No reviews yet.{" "}
          <Link href="/review/new" className="text-accent hover:underline">
            Stamp the first one
          </Link>
        </p>
      )}
      <div className="flex flex-col gap-4">
        {reviews.map((r, i) => (
          <ReviewCard key={r.id} review={r} delay={i * 60} />
        ))}
      </div>
    </div>
  );
}
