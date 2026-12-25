"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { API_URL, errorText, authHeaders, currentUser, type User } from "@/lib/api";
import type { Community } from "../page";

type Poll = { options: string[]; counts: number[]; total: number; my_vote: number | null };
type Post = {
  id: string;
  kind: "discussion" | "question" | "poll";
  title: string;
  body: string | null;
  created_at: string;
  user: User;
  poll: Poll | null;
};

const KIND_BADGE: Record<Post["kind"], string> = {
  discussion: "💬 Discussion",
  question: "❓ Question",
  poll: "📊 Poll",
};

export default function HubPage() {
  const { slug } = useParams<{ slug: string }>();
  const [hub, setHub] = useState<Community | null>(null);
  const [posts, setPosts] = useState<Post[] | null>(null);
  const [form, setForm] = useState({ kind: "discussion", title: "", body: "", options: "" });
  const [error, setError] = useState<string | null>(null);
  const [missing, setMissing] = useState<string | null>(null);

  const load = useCallback(() => {
    const get = async (path: string) => {
      const r = await fetch(`${API_URL}/communities/${slug}${path}`, { headers: authHeaders() });
      if (!r.ok) throw new Error(r.status === 404 ? "Community not found" : "Failed to load");
      return r.json();
    };
    Promise.all([get(""), get("/posts")])
      .then(([community, list]) => {
        setHub(community);
        setPosts(list);
      })
      .catch((e) => setMissing(e.message));
  }, [slug]);
  useEffect(load, [load]);

  async function createPost(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser()) return void (location.href = "/login");
    setError(null);
    const res = await fetch(`${API_URL}/communities/${slug}/posts`, {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({
        kind: form.kind,
        title: form.title,
        body: form.body || null,
        poll_options: form.kind === "poll" ? form.options.split(",").map((s) => s.trim()) : null,
      }),
    });
    const data = await res.json();
    if (!res.ok)
      return setError(errorText(data, "Failed to post"));
    setForm({ kind: "discussion", title: "", body: "", options: "" });
    setPosts((ps) => [data, ...(ps ?? [])]);
  }

  async function votePoll(postId: string, idx: number) {
    if (!currentUser()) return void (location.href = "/login");
    const res = await fetch(`${API_URL}/posts/${postId}/poll-vote`, {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({ option_index: idx }),
    });
    if (res.ok) {
      const updated: Post = await res.json();
      setPosts((ps) => ps?.map((p) => (p.id === updated.id ? updated : p)) ?? null);
    }
  }

  if (missing) return <p className="text-center text-sm text-muted">{missing}</p>;

  const input = "rounded-lg border border-line bg-paper px-3 py-2 text-sm";

  return (
    <div className="mx-auto max-w-2xl">
      <div className="mb-1 text-xs uppercase tracking-wider text-muted">
        <Link href="/hub" className="hover:text-accent">Communities</Link> /
      </div>
      <h1 className="mb-1 font-display text-3xl">{hub?.name ?? "…"}</h1>
      <p className="mb-6 text-sm text-muted">
        {hub?.description}{" "}
        {hub?.category_slug && (
          <Link href={`/c/${hub.category_slug}`} className="text-accent hover:underline">
            Browse the catalog →
          </Link>
        )}
      </p>

      <form onSubmit={createPost} className="mb-8 flex flex-col gap-2 rounded-xl border border-line bg-surface p-4">
        <div className="flex gap-2">
          <select
            className={input}
            value={form.kind}
            onChange={(e) => setForm({ ...form, kind: e.target.value })}
          >
            <option value="discussion">Discussion</option>
            <option value="question">Question</option>
            <option value="poll">Poll</option>
          </select>
          <input
            className={`${input} min-w-0 flex-1`}
            placeholder={form.kind === "question" ? "Ask the community…" : "Title…"}
            value={form.title}
            onChange={(e) => setForm({ ...form, title: e.target.value })}
            required
          />
        </div>
        {form.kind === "poll" ? (
          <input
            className={input}
            placeholder="Poll options, comma separated (2–6)"
            value={form.options}
            onChange={(e) => setForm({ ...form, options: e.target.value })}
            required
          />
        ) : (
          <textarea
            className={`${input} min-h-16`}
            placeholder="Say more (optional)…"
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
          />
        )}
        {error && <p className="text-sm text-danger">{error}</p>}
        <button className="press self-end rounded-lg bg-accent px-4 py-1.5 text-sm font-medium text-paper hover:opacity-90">
          Post
        </button>
      </form>

      <div className="flex flex-col gap-3">
        {posts?.map((p, i) => (
          <article
            key={p.id}
            className="rise rounded-xl border border-line bg-surface p-4"
            style={{ animationDelay: `${i * 60}ms` }}
          >
            <div className="mb-1 flex items-center gap-2 text-xs text-muted">
              <span className="rounded-full bg-accent-soft px-2 py-0.5 font-medium text-accent">
                {KIND_BADGE[p.kind]}
              </span>
              <Link href={`/u/${p.user.username}`} className="font-semibold text-ink hover:text-accent">
                {p.user.display_name}
              </Link>
              <span className="ml-auto tabular-nums">{p.created_at.slice(0, 10)}</span>
            </div>
            <h2 className="font-display text-lg">{p.title}</h2>
            {p.body && <p className="mt-1 text-sm text-ink/90">{p.body}</p>}
            {p.poll && (
              <div className="mt-3 flex flex-col gap-1.5">
                {p.poll.options.map((opt, idx) => {
                  const count = p.poll!.counts[idx];
                  const pct = p.poll!.total ? Math.round((count / p.poll!.total) * 100) : 0;
                  const mine = p.poll!.my_vote === idx;
                  return (
                    <button
                      key={idx}
                      onClick={() => votePoll(p.id, idx)}
                      className={`press relative overflow-hidden rounded-lg border px-3 py-2 text-left text-sm transition-colors ${
                        mine ? "border-accent" : "border-line hover:border-accent/50"
                      }`}
                    >
                      <span
                        className="absolute inset-y-0 left-0 bg-accent-soft transition-[width] duration-700 ease-out"
                        style={{ width: `${pct}%` }}
                      />
                      <span className="relative flex justify-between">
                        <span>{mine && "✓ "}{opt}</span>
                        <span className="text-xs text-muted tabular-nums">{pct}% · {count}</span>
                      </span>
                    </button>
                  );
                })}
                <p className="text-xs text-muted tabular-nums">{p.poll.total} votes</p>
              </div>
            )}
          </article>
        ))}
        {posts?.length === 0 && (
          <p className="rounded-xl border border-line bg-surface p-8 text-center text-sm text-muted">
            No posts yet — start the first discussion.
          </p>
        )}
      </div>
    </div>
  );
}
