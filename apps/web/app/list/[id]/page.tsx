"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { API_URL, authHeaders, currentUser, type Collection } from "@/lib/api";
import { RatingStars } from "@/components/RatingStars";
import { PageSkeleton } from "@/components/Skeleton";

export default function ListPage() {
  const { id } = useParams<{ id: string }>();
  const [list, setList] = useState<Collection | null>(null);
  const [error, setError] = useState<string | null>(null);
  const me = currentUser();
  const isOwner = list != null && me?.id === list.user.id;

  function load() {
    fetch(`${API_URL}/collections/${id}`, { headers: authHeaders() })
      .then(async (r) => {
        if (!r.ok) throw new Error("List not found");
        setList(await r.json());
      })
      .catch((e) => setError(e.message));
  }
  useEffect(load, [id]);

  async function toggle(itemId: string, status: string) {
    await fetch(`${API_URL}/collections/${id}/items/${itemId}`, {
      method: "PATCH",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({ status: status === "done" ? "todo" : "done" }),
    });
    load();
  }

  async function remove(itemId: string) {
    await fetch(`${API_URL}/collections/${id}/items/${itemId}`, {
      method: "DELETE",
      headers: authHeaders(),
    });
    load();
  }

  if (error) return <p className="text-center text-sm text-muted">{error}</p>;
  if (!list) return <PageSkeleton />;

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-1 text-xs uppercase tracking-wide text-muted">
        {list.kind === "bucket_list" ? "🎯 Bucket list" : "📌 Collection"} by{" "}
        <Link href={`/u/${list.user.username}`} className="text-accent hover:underline">
          @{list.user.username}
        </Link>
      </div>
      <h1 className="mb-1 font-display text-3xl">{list.title}</h1>
      {list.description && <p className="mb-2 text-sm text-muted">{list.description}</p>}
      {list.kind === "bucket_list" && (
        <p className="mb-6 text-sm text-accent tabular-nums">
          {list.done_count}/{list.entry_count} done
        </p>
      )}

      <ol className="mt-4 flex flex-col gap-2">
        {list.entries?.map((e) => (
          <li key={e.item.id} className="flex items-center gap-3 rounded-lg border border-line bg-surface px-4 py-3">
            {isOwner && list.kind === "bucket_list" && (
              <button
                onClick={() => toggle(e.item.id, e.status)}
                aria-label={e.status === "done" ? "Mark as todo" : "Mark as done"}
                className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-xs ${
                  e.status === "done" ? "border-accent bg-accent text-paper" : "border-line text-transparent hover:border-accent"
                }`}
              >
                ✓
              </button>
            )}
            <span className="shrink-0">{e.item.category.icon}</span>
            <div className="min-w-0 flex-1">
              <Link
                href={`/i/${e.item.category.slug}/${e.item.slug}`}
                className={`font-medium hover:text-accent ${e.status === "done" ? "line-through opacity-60" : ""}`}
              >
                {e.item.name}
              </Link>
              {e.note && <p className="truncate text-xs text-muted">{e.note}</p>}
            </div>
            {e.item.stats?.weighted_rating != null && (
              <span className="flex items-center gap-1 text-xs tabular-nums text-muted">
                <RatingStars rating={e.item.stats.weighted_rating} size="text-xs" />
                {e.item.stats.weighted_rating.toFixed(1)}
              </span>
            )}
            {isOwner && (
              <button onClick={() => remove(e.item.id)} className="text-xs text-muted hover:text-danger">
                remove
              </button>
            )}
          </li>
        ))}
        {list.entries?.length === 0 && (
          <p className="rounded-xl border border-line bg-surface p-6 text-center text-sm text-muted">
            Empty list — add items from any item page.
          </p>
        )}
      </ol>
    </div>
  );
}
