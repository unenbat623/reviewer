"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { API_URL, authHeaders } from "@/lib/api";
import { PageSkeleton } from "@/components/Skeleton";

export type Community = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  member_count: number;
  category_slug: string | null;
  is_member: boolean;
};

const ICONS: Record<string, string> = {
  movies: "🎬", "tv-shows": "📺", anime: "🌸", books: "📚", games: "🎮",
  restaurants: "🍜", cafes: "☕", travel: "🗺️", products: "📱", music: "🎵",
};

export default function HubsPage() {
  const [hubs, setHubs] = useState<Community[] | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/communities`, { headers: authHeaders() })
      .then((r) => r.json())
      .then(setHubs)
      .catch(() => setHubs([]));
  }, []);

  async function toggleJoin(slug: string) {
    const res = await fetch(`${API_URL}/communities/${slug}/join`, {
      method: "POST",
      headers: authHeaders(),
    });
    if (res.status === 401) return void (location.href = "/login");
    if (res.ok)
      setHubs((hs) =>
        hs?.map((h) =>
          h.slug === slug
            ? { ...h, is_member: !h.is_member, member_count: h.member_count + (h.is_member ? -1 : 1) }
            : h
        ) ?? null
      );
  }

  if (!hubs) return <PageSkeleton />;

  return (
    <div>
      <h1 className="mb-1 font-display text-3xl">Communities</h1>
      <p className="mb-6 text-sm text-muted">Every category has its own hub — discussions, questions, polls.</p>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {hubs.map((h, i) => (
          <div
            key={h.id}
            className="rise lift flex flex-col rounded-xl border border-line bg-surface p-4"
            style={{ animationDelay: `${i * 50}ms` }}
          >
            <Link href={`/hub/${h.slug}`} className="group flex-1">
              <div className="mb-2 text-3xl">{ICONS[h.slug] ?? "💬"}</div>
              <h2 className="font-display text-lg transition-colors group-hover:text-accent">{h.name}</h2>
              <p className="mt-1 text-sm text-muted">{h.description}</p>
            </Link>
            <div className="mt-3 flex items-center justify-between">
              <span className="text-xs text-muted tabular-nums">{h.member_count} members</span>
              <button
                onClick={() => toggleJoin(h.slug)}
                className={
                  h.is_member
                    ? "press rounded-full border border-line px-3 py-1 text-xs text-muted hover:border-danger hover:text-danger"
                    : "press rounded-full bg-accent px-3 py-1 text-xs font-medium text-paper hover:opacity-90"
                }
              >
                {h.is_member ? "Joined" : "Join"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
