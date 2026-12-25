"use client";

import Link from "next/link";
import { useState } from "react";
import { API_URL, authHeaders, currentUser, type User } from "@/lib/api";
import { Avatar } from "./Avatar";

type Comment = {
  id: string;
  body: string;
  parent_id: string | null;
  created_at: string;
  user: User;
};

export function ReviewActions({
  reviewId,
  likeCount,
  helpfulCount,
  commentCount,
}: {
  reviewId: string;
  likeCount: number;
  helpfulCount: number;
  commentCount: number;
}) {
  const [likes, setLikes] = useState(likeCount);
  const [helpfuls, setHelpfuls] = useState(helpfulCount);
  const [liked, setLiked] = useState(false);
  const [markedHelpful, setMarkedHelpful] = useState(false);
  const [open, setOpen] = useState(false);
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [nComments, setNComments] = useState(commentCount);
  const [draft, setDraft] = useState("");

  async function react(kind: "like" | "helpful") {
    const res = await fetch(`${API_URL}/reviews/${reviewId}/reactions/${kind}`, {
      method: "POST",
      headers: authHeaders(),
    });
    if (res.status === 401) return void (location.href = "/login");
    if (!res.ok) return;
    if (kind === "like") {
      setLikes((n) => n + (liked ? -1 : 1));
      setLiked((v) => !v);
    } else {
      setHelpfuls((n) => n + (markedHelpful ? -1 : 1));
      setMarkedHelpful((v) => !v);
    }
  }

  async function toggleComments() {
    setOpen((o) => !o);
    if (comments === null) {
      const res = await fetch(`${API_URL}/reviews/${reviewId}/comments`, { headers: authHeaders() });
      if (res.ok) setComments(await res.json());
    }
  }

  async function postComment(e: React.FormEvent) {
    e.preventDefault();
    if (!currentUser()) return void (location.href = "/login");
    const res = await fetch(`${API_URL}/reviews/${reviewId}/comments`, {
      method: "POST",
      headers: { "content-type": "application/json", ...authHeaders() },
      body: JSON.stringify({ body: draft }),
    });
    if (res.status === 401) return void (location.href = "/login");
    if (res.ok) {
      const c: Comment = await res.json();
      setComments((cs) => [...(cs ?? []), c]);
      setNComments((n) => n + 1);
      setDraft("");
    }
  }

  const btn = "flex items-center gap-1 tabular-nums transition-colors";

  return (
    <div>
      <div className="flex items-center gap-4 text-xs text-muted">
        <button onClick={() => react("like")} className={`${btn} ${liked ? "text-danger" : "hover:text-danger"}`}>
          {liked ? "♥" : "♡"} {likes}
        </button>
        <button
          onClick={() => react("helpful")}
          className={`${btn} ${markedHelpful ? "text-accent" : "hover:text-accent"}`}
        >
          ✓ helpful {helpfuls}
        </button>
        <button onClick={toggleComments} className={`${btn} hover:text-accent`}>
          💬 {nComments}
        </button>
      </div>

      {open && (
        <div className="mt-3 border-t border-line pt-3">
          {comments === null && <p className="text-xs text-muted">Loading…</p>}
          <ol className="flex flex-col gap-2">
            {comments?.map((c) => (
              <li key={c.id} className="flex gap-2.5 rounded-lg bg-paper px-3 py-2 text-sm">
                <Link href={`/u/${c.user.username}`} className="mt-0.5 shrink-0">
                  <Avatar user={c.user} size={26} />
                </Link>
                <div className="min-w-0">
                  <Link href={`/u/${c.user.username}`} className="font-semibold hover:text-accent">
                    {c.user.display_name}
                  </Link>{" "}
                  <span className="text-xs text-muted tabular-nums">{c.created_at.slice(0, 10)}</span>
                  <p className="mt-0.5">{c.body}</p>
                </div>
              </li>
            ))}
          </ol>
          <form onSubmit={postComment} className="mt-2 flex gap-2">
            <input
              className="min-w-0 flex-1 rounded-lg border border-line bg-paper px-3 py-1.5 text-sm"
              placeholder="Add a comment…"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              required
              maxLength={4000}
            />
            <button className="rounded-lg bg-accent px-3 py-1.5 text-sm font-medium text-paper hover:opacity-90">
              Post
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
