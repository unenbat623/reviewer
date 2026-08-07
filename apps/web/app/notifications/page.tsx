"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { API_URL, authHeaders, type User } from "@/lib/api";

type Notification = {
  id: string;
  kind: "follow" | "like" | "helpful" | "comment";
  payload: { username?: string; item_name?: string; snippet?: string; review_id?: string };
  read_at: string | null;
  created_at: string;
  actor: User | null;
};

const VERBS: Record<Notification["kind"], string> = {
  follow: "started following you",
  like: "liked your review of",
  helpful: "found your review helpful —",
  comment: "commented on your review of",
};

export default function NotificationsPage() {
  const [items, setItems] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/me/notifications`, { headers: authHeaders() })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 401 ? "Sign in to see notifications." : "Failed to load");
        const data = await r.json();
        setItems(data.notifications);
        if (data.unread_count > 0) {
          await fetch(`${API_URL}/me/notifications/read`, { method: "POST", headers: authHeaders() });
          window.dispatchEvent(new Event("lr-notifs-read"));
        }
      })
      .catch((e) => setError(e.message));
  }, []);

  if (error)
    return (
      <p className="text-center text-sm text-muted">
        {error} <Link href="/login" className="text-accent underline">Sign in</Link>
      </p>
    );
  if (!items) return <p className="text-center text-sm text-muted">Loading…</p>;

  return (
    <div className="mx-auto max-w-xl">
      <h1 className="mb-6 font-display text-3xl">Notifications</h1>
      <ol className="flex flex-col gap-2">
        {items.length === 0 && (
          <p className="rounded-xl border border-line bg-surface p-6 text-center text-sm text-muted">
            Nothing yet — publish reviews and follow people.
          </p>
        )}
        {items.map((n) => (
          <li
            key={n.id}
            className={`rounded-lg border px-4 py-3 text-sm ${
              n.read_at ? "border-line bg-surface" : "border-accent/40 bg-accent-soft"
            }`}
          >
            {n.actor && (
              <Link href={`/u/${n.actor.username}`} className="font-semibold hover:text-accent">
                {n.actor.display_name}
              </Link>
            )}{" "}
            {VERBS[n.kind]}{" "}
            {n.payload.item_name && <span className="font-medium">{n.payload.item_name}</span>}
            {n.payload.snippet && <p className="mt-1 text-muted">“{n.payload.snippet}”</p>}
            <div className="mt-1 text-xs text-muted tabular-nums">
              {n.created_at.slice(0, 16).replace("T", " ")}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
