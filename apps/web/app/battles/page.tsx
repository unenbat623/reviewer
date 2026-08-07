"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { API_URL, authHeaders, type Item } from "@/lib/api";
import { PageSkeleton } from "@/components/Skeleton";

type Battle = {
  id: string;
  item_a: Item;
  item_b: Item;
  votes_a: number;
  votes_b: number;
  my_choice: "a" | "b" | null;
  created_at: string;
};

function Side({
  item,
  active,
  onVote,
  align,
}: {
  item: Item;
  active: boolean;
  onVote: () => void;
  align: "left" | "right";
}) {
  return (
    <button
      onClick={onVote}
      className={`press group flex-1 overflow-hidden rounded-xl border-2 text-left transition-all duration-300 ${
        active ? "border-accent shadow-lg" : "border-line hover:border-accent/50"
      }`}
    >
      <span className="img-zoom relative block aspect-[16/10] overflow-hidden bg-accent-soft">
        {item.image_url ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={item.image_url} alt={item.name} loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <span className="flex h-full w-full items-center justify-center text-4xl">{item.category.icon}</span>
        )}
        {active && (
          <span className="stamp-pop absolute right-2 top-2 rounded-full bg-accent px-2 py-0.5 text-xs font-bold text-paper">
            your pick ✓
          </span>
        )}
      </span>
      <span className={`block p-3 ${align === "right" ? "text-right" : ""}`}>
        <span className="block truncate font-display text-base group-hover:text-accent">{item.name}</span>
        <span className="block text-xs text-muted">
          {item.category.icon} {item.category.name}
        </span>
      </span>
    </button>
  );
}

export default function BattlesPage() {
  const [battles, setBattles] = useState<Battle[] | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/battles`, { headers: authHeaders() })
      .then((r) => r.json())
      .then(setBattles)
      .catch(() => setBattles([]));
  }, []);

  async function vote(id: string, choice: "a" | "b") {
    const res = await fetch(`${API_URL}/battles/${id}/vote`, {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({ choice }),
    });
    if (res.status === 401) return void (location.href = "/login");
    if (res.ok) {
      const updated: Battle = await res.json();
      setBattles((bs) => bs?.map((b) => (b.id === updated.id ? updated : b)) ?? null);
    }
  }

  if (!battles) return <PageSkeleton />;

  return (
    <div className="mx-auto max-w-2xl">
      <h1 className="mb-1 font-display text-3xl">Review Battles</h1>
      <p className="mb-8 text-sm text-muted">
        Two contenders, one tap. Tap your pick — tap again to retract.
      </p>
      <div className="flex flex-col gap-8">
        {battles.map((b, i) => {
          const total = b.votes_a + b.votes_b;
          const pctA = total ? Math.round((b.votes_a / total) * 100) : 50;
          return (
            <section key={b.id} className="rise" style={{ animationDelay: `${i * 80}ms` }}>
              <div className="relative flex gap-3">
                <Side item={b.item_a} active={b.my_choice === "a"} onVote={() => vote(b.id, "a")} align="left" />
                <span className="pointer-events-none absolute left-1/2 top-[38%] z-10 -translate-x-1/2 rounded-full border border-line bg-surface px-2.5 py-1 font-display text-sm font-bold text-gold shadow-md">
                  VS
                </span>
                <Side item={b.item_b} active={b.my_choice === "b"} onVote={() => vote(b.id, "b")} align="right" />
              </div>
              <div className="mt-3 px-1">
                <div className="flex h-2.5 overflow-hidden rounded-full bg-line">
                  <div
                    className="rounded-l-full bg-accent transition-[width] duration-700 ease-out"
                    style={{ width: `${pctA}%` }}
                  />
                  <div
                    className="rounded-r-full bg-gold transition-[width] duration-700 ease-out"
                    style={{ width: `${100 - pctA}%` }}
                  />
                </div>
                <div className="mt-1 flex justify-between text-xs text-muted tabular-nums">
                  <span className="text-accent">{pctA}% · {b.votes_a} votes</span>
                  <span className="text-gold">{100 - pctA}% · {b.votes_b} votes</span>
                </div>
              </div>
            </section>
          );
        })}
        {battles.length === 0 && (
          <p className="rounded-xl border border-line bg-surface p-8 text-center text-sm text-muted">
            No battles yet.
          </p>
        )}
      </div>
      <p className="mt-8 text-center text-xs text-muted">
        Want a new matchup? Start one from any two item pages — coming soon. For now,{" "}
        <Link href="/discover" className="text-accent hover:underline">explore items</Link>.
      </p>
    </div>
  );
}
