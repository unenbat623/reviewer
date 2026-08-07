"use client";

import { useState } from "react";
import { API_URL, authHeaders, currentUser } from "@/lib/api";

export function FollowButton({ username, initialFollowing }: { username: string; initialFollowing: boolean }) {
  const [following, setFollowing] = useState(initialFollowing);
  const me = typeof window !== "undefined" ? currentUser() : null;
  if (me?.username === username) return null;

  async function toggle() {
    const res = await fetch(`${API_URL}/users/${username}/follow`, {
      method: "POST",
      headers: authHeaders(),
    });
    if (res.status === 401) return void (location.href = "/login");
    if (res.ok) setFollowing((f) => !f);
  }

  return (
    <button
      onClick={toggle}
      className={
        following
          ? "rounded-full border border-line px-4 py-1.5 text-sm text-muted hover:border-danger hover:text-danger"
          : "rounded-full bg-accent px-4 py-1.5 text-sm font-medium text-paper hover:opacity-90"
      }
    >
      {following ? "Following" : "Follow"}
    </button>
  );
}
