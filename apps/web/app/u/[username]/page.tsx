"use client";

import * as Tabs from "@radix-ui/react-tabs";
import { motion } from "motion/react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import {
  API_URL,
  authHeaders,
  currentUser,
  type Collection,
  type Profile,
  type Review,
  type User,
} from "@/lib/api";
import { Avatar } from "@/components/Avatar";
import { ReviewCard } from "@/components/ReviewCard";
import { EditProfile } from "./EditProfile";
import { FollowButton } from "./FollowButton";
import { PageSkeleton } from "@/components/Skeleton";

type Taste = {
  categories: { slug: string; name: string; icon: string | null; count: number; avg_rating: number }[];
  top_moods: string[];
  generosity: number;
  total_reviews: number;
};

const TABS = [
  { id: "overview", label: "Overview" },
  { id: "reviews", label: "Reviews" },
  { id: "lists", label: "Lists" },
];

export default function ProfilePage() {
  const { username } = useParams<{ username: string }>();
  const [profile, setProfile] = useState<Profile | null>(null);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [lists, setLists] = useState<Collection[]>([]);
  const [taste, setTaste] = useState<Taste | null>(null);
  const [tab, setTab] = useState("overview");
  const [error, setError] = useState<string | null>(null);
  const me = currentUser();
  const isOwn = me?.username === username;

  const load = useCallback(() => {
    fetch(`${API_URL}/users/${username}`, { headers: authHeaders() })
      .then(async (r) => {
        if (!r.ok) throw new Error("User not found");
        setProfile(await r.json());
      })
      .catch((e) => setError(e.message));
    fetch(`${API_URL}/users/${username}/reviews`, { headers: authHeaders() })
      .then((r) => r.json()).then(setReviews).catch(() => {});
    fetch(`${API_URL}/users/${username}/collections`, { headers: authHeaders() })
      .then((r) => r.json()).then(setLists).catch(() => {});
    fetch(`${API_URL}/users/${username}/taste`)
      .then((r) => (r.ok ? r.json() : null)).then(setTaste).catch(() => {});
  }, [username]);
  useEffect(load, [load]);

  if (error) return <p className="text-center text-sm text-muted">{error}</p>;
  if (!profile) return <PageSkeleton />;

  const u = profile.user;
  const banner = reviews.find((r) => r.item.image_url)?.item.image_url;
  const maxCount = taste ? Math.max(...taste.categories.map((c) => c.count), 1) : 1;

  return (
    <div className="mx-auto max-w-2xl">
      {/* ---- hero ---- */}
      <div className="rise relative mb-6 overflow-hidden rounded-2xl border border-line bg-surface">
        <div className="relative h-28 sm:h-36">
          {banner ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={banner} alt="" aria-hidden
                className="h-full w-full scale-110 object-cover opacity-50 blur-xl" />
              <div className="absolute inset-0 bg-gradient-to-t from-surface to-transparent" />
            </>
          ) : (
            <div className="h-full w-full bg-gradient-to-br from-accent-soft to-surface" />
          )}
        </div>
        <div className="relative px-5 pb-5">
          <div className="-mt-10 flex flex-wrap items-end gap-4">
            <motion.div initial={{ scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 300, damping: 20 }}>
              <Avatar user={u} size={88} className="border-4 border-surface shadow-xl" />
            </motion.div>
            <div className="min-w-0 flex-1 pb-1">
              <h1 className="flex items-center gap-1.5 font-display text-2xl leading-tight">
                {u.display_name}
                {u.is_verified && (
                  <span className="text-base text-accent" title="Verified">✓</span>
                )}
              </h1>
              <p className="text-sm text-muted">@{u.username} · Lv {u.level}</p>
            </div>
            <div className="pb-1">
              {isOwn ? (
                <EditProfile user={u} onSaved={() => load()} />
              ) : (
                <FollowButton username={u.username} initialFollowing={profile.is_following} />
              )}
            </div>
          </div>
          {u.bio && <p className="mt-3 max-w-prose text-sm text-muted">{u.bio}</p>}
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-2 text-sm tabular-nums">
            <span><b>{profile.review_count}</b> <span className="text-muted">reviews</span></span>
            <span><b>{profile.follower_count}</b> <span className="text-muted">followers</span></span>
            <span><b>{profile.following_count}</b> <span className="text-muted">following</span></span>
            <span className="rounded-full bg-gold-soft px-2.5 py-0.5 text-xs font-medium text-gold">
              trust {Math.round(u.trust_score)}
            </span>
            <span className="rounded-full bg-accent-soft px-2.5 py-0.5 text-xs font-medium text-accent tabular-nums">
              {u.xp} XP
            </span>
          </div>
        </div>
      </div>

      {/* ---- tabs ---- */}
      <Tabs.Root value={tab} onValueChange={setTab}>
        <Tabs.List className="mb-5 flex border-b border-line" aria-label="Profile sections">
          {TABS.map((t) => (
            <Tabs.Trigger
              key={t.id}
              value={t.id}
              className={`relative px-4 py-2.5 text-sm transition-colors ${
                tab === t.id ? "font-medium text-ink" : "text-muted hover:text-ink"
              }`}
            >
              {t.label}
              {t.id === "reviews" && (
                <span className="ml-1.5 text-xs text-muted tabular-nums">{reviews.length}</span>
              )}
              {t.id === "lists" && (
                <span className="ml-1.5 text-xs text-muted tabular-nums">{lists.length}</span>
              )}
              {tab === t.id && (
                <motion.span
                  layoutId="profile-tab"
                  className="absolute inset-x-2 -bottom-px h-0.5 rounded-full bg-accent"
                  transition={{ type: "spring", stiffness: 500, damping: 40 }}
                />
              )}
            </Tabs.Trigger>
          ))}
        </Tabs.List>

        <Tabs.Content value="overview" className="outline-none">
          {taste && taste.total_reviews > 0 && (
            <div className="rise mb-6 rounded-xl border border-line bg-surface p-5">
              <h2 className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted">Taste</h2>
              <p className="mb-4 text-sm text-muted">
                Rates{" "}
                <span className="font-medium text-ink">
                  {taste.generosity >= 0.3 ? "generously" : taste.generosity <= -0.3 ? "critically" : "evenly"}
                </span>
                {taste.top_moods.length > 0 && (
                  <> · moods: <span className="text-accent">{taste.top_moods.join(", ")}</span></>
                )}
              </p>
              <div className="flex flex-col gap-1.5">
                {taste.categories.slice(0, 5).map((c) => (
                  <div key={c.slug} className="flex items-center gap-2 text-sm">
                    <span className="w-28 shrink-0 truncate text-muted">{c.icon} {c.name}</span>
                    <div className="h-2 flex-1 overflow-hidden rounded bg-line">
                      <div className="h-full rounded bg-accent transition-[width] duration-700"
                        style={{ width: `${(c.count / maxCount) * 100}%` }} />
                    </div>
                    <span className="w-16 shrink-0 text-right text-xs text-muted tabular-nums">
                      ★{c.avg_rating.toFixed(1)} · {c.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          <div className="flex flex-col gap-4">
            {reviews.slice(0, 3).map((r, i) => (
              <ReviewCard key={r.id} review={r} delay={i * 60} />
            ))}
            {reviews.length > 3 && (
              <button onClick={() => setTab("reviews")}
                className="press rounded-xl border border-line bg-surface py-2.5 text-sm text-accent transition-colors hover:border-accent">
                See all {reviews.length} reviews →
              </button>
            )}
          </div>
        </Tabs.Content>

        <Tabs.Content value="reviews" className="outline-none">
          <div className="flex flex-col gap-4">
            {reviews.map((r, i) => (
              <ReviewCard key={r.id} review={r} delay={i * 50} />
            ))}
            {reviews.length === 0 && (
              <p className="rounded-xl border border-line bg-surface p-8 text-center text-sm text-muted">
                No public reviews yet.
              </p>
            )}
          </div>
        </Tabs.Content>

        <Tabs.Content value="lists" className="outline-none">
          <div className="grid gap-3 sm:grid-cols-2">
            {lists.map((c, i) => (
              <Link key={c.id} href={`/list/${c.id}`}
                className="rise lift rounded-xl border border-line bg-surface p-4 hover:border-accent"
                style={{ animationDelay: `${i * 50}ms` }}>
                <div className="mb-1 text-xs uppercase tracking-wide text-muted">
                  {c.kind === "bucket_list" ? "🎯 Bucket list" : "📌 Collection"}
                </div>
                <h3 className="font-display">{c.title}</h3>
                <p className="mt-1 text-sm text-muted tabular-nums">
                  {c.kind === "bucket_list" ? `${c.done_count}/${c.entry_count} done` : `${c.entry_count} items`}
                </p>
                {c.kind === "bucket_list" && c.entry_count > 0 && (
                  <div className="mt-2 h-1.5 overflow-hidden rounded bg-line">
                    <div className="h-full bg-accent" style={{ width: `${(c.done_count / c.entry_count) * 100}%` }} />
                  </div>
                )}
              </Link>
            ))}
            {lists.length === 0 && (
              <p className="col-span-full rounded-xl border border-line bg-surface p-8 text-center text-sm text-muted">
                No public lists yet.
              </p>
            )}
          </div>
        </Tabs.Content>
      </Tabs.Root>
    </div>
  );
}
