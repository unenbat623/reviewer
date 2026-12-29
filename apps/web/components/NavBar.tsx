"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { motion } from "motion/react";
import { API_URL, authHeaders, type User } from "@/lib/api";
import { Avatar } from "./Avatar";

function subscribeAuth(cb: () => void) {
  window.addEventListener("lr-auth", cb);
  window.addEventListener("storage", cb);
  return () => {
    window.removeEventListener("lr-auth", cb);
    window.removeEventListener("storage", cb);
  };
}

function Icon({ d, size = 20 }: { d: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d={d} />
    </svg>
  );
}

const ICONS = {
  feed: "M3 12l9-9 9 9M5 10v10h5v-6h4v6h5V10",
  discover: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM16 8l-2.5 5.5L8 16l2.5-5.5L16 8z",
  hubs: "M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2M9 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM23 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75",
  battles: "M13 2L3 14h7l-1 8 10-12h-7l1-8z",
  passport: "M4 4h16v16H4zM4 9h16M9 4v5",
  map: "M9 20l-6-2V4l6 2m0 14l6-2m-6 2V6m6 12l6 2V6l-6-2m0 14V4M9 6l6-2",
  lists: "M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z",
  bell: "M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9M13.7 21a2 2 0 0 1-3.4 0",
  signin: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2M16 7a4 4 0 1 1-8 0 4 4 0 0 1 8 0z",
  search: "M21 21l-4.35-4.35M17 11a6 6 0 1 1-12 0 6 6 0 0 1 12 0z",
  signout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9",
};

function useUnread(user: User | null) {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    if (!user) return;
    const token = localStorage.getItem("lr_token");
    let ws: WebSocket | null = null;
    let fallback: ReturnType<typeof setInterval> | null = null;

    const poll = () =>
      fetch(`${API_URL}/me/notifications`, { headers: authHeaders() })
        .then((r) => (r.ok ? r.json() : null))
        .then((d) => d && setUnread(d.unread_count))
        .catch(() => {});

    // live pushes over WebSocket; slow polling only as a safety net
    try {
      // the token travels as a subprotocol: addresses end up in logs
      ws = new WebSocket(`${location.origin.replace(/^http/, "ws")}${API_URL}/ws`, ["lifereview", token ?? ""]);
      ws.onmessage = (e) => {
        const data = JSON.parse(e.data);
        if (typeof data.unread === "number") setUnread(data.unread);
      };
      ws.onerror = () => poll();
    } catch {
      poll();
    }
    fallback = setInterval(poll, 120_000);

    const onRead = () => setUnread(0);
    window.addEventListener("lr-notifs-read", onRead);
    return () => {
      ws?.close();
      if (fallback) clearInterval(fallback);
      window.removeEventListener("lr-notifs-read", onRead);
    };
  }, [user]);
  return unread;
}

export function NavBar() {
  const pathname = usePathname();
  const router = useRouter();
  const rawUser = useSyncExternalStore(
    subscribeAuth,
    () => localStorage.getItem("lr_user"),
    () => null
  );
  const user = useMemo<User | null>(() => (rawUser ? JSON.parse(rawUser) : null), [rawUser]);
  const unread = useUnread(user);

  const isActive = (href: string, exact?: boolean) =>
    exact ? pathname === href : pathname.startsWith(href);

  const signOut = () => {
    localStorage.removeItem("lr_token");
    localStorage.removeItem("lr_user");
    window.dispatchEvent(new Event("lr-auth"));
    router.push("/");
  };

  const mainNav = [
    { href: "/", label: "Feed", icon: ICONS.feed, exact: true },
    { href: "/discover", label: "Discover", icon: ICONS.discover },
    { href: "/hub", label: "Hubs", icon: ICONS.hubs },
    { href: "/battles", label: "Battles", icon: ICONS.battles },
  ];
  const youNav = user
    ? [
        { href: "/passport", label: "Passport", icon: ICONS.passport },
        { href: "/map", label: "Map", icon: ICONS.map },
        { href: "/lists", label: "Lists", icon: ICONS.lists },
        { href: "/notifications", label: "Notifications", icon: ICONS.bell, badge: unread },
      ]
    : [];

  return (
    <>
      {/* ================= desktop sidebar ================= */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-60 flex-col border-r border-line bg-surface/60 px-4 py-6 backdrop-blur-md md:flex">
        <Link href="/" className="mb-6 flex items-center gap-2.5 px-2 font-display text-[22px] font-semibold text-accent">
          <img src="/icon.svg" alt="" className="h-9 w-9" />
          LifeReview
        </Link>

        <form action="/search" role="search" className="relative mb-5">
          <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted">
            <Icon d={ICONS.search} size={15} />
          </span>
          <input
            name="q"
            placeholder="Search…"
            className="w-full rounded-full border border-line bg-paper py-2 pl-9 pr-3 text-sm outline-none transition-colors focus:border-accent"
          />
        </form>

        <nav className="flex flex-col gap-0.5" aria-label="Primary">
          {mainNav.map((l) => {
            const active = isActive(l.href, l.exact);
            return (
              <Link
                key={l.href}
                href={l.href}
                className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors ${
                  active ? "font-semibold text-accent" : "text-muted hover:bg-surface-2 hover:text-ink"
                }`}
              >
                {active && (
                  <motion.span
                    layoutId="side-pill"
                    className="absolute inset-0 rounded-xl bg-accent-soft"
                    transition={{ type: "spring", stiffness: 450, damping: 38 }}
                  />
                )}
                <span className="relative"><Icon d={l.icon} /></span>
                <span className="relative">{l.label}</span>
              </Link>
            );
          })}
        </nav>

        {youNav.length > 0 && (
          <>
            <div className="mb-1 mt-5 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-muted/70">
              You
            </div>
            <nav className="flex flex-col gap-0.5" aria-label="Personal">
              {youNav.map((l) => {
                const active = isActive(l.href);
                return (
                  <Link
                    key={l.href}
                    href={l.href}
                    className={`relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-[15px] transition-colors ${
                      active ? "font-semibold text-accent" : "text-muted hover:bg-surface-2 hover:text-ink"
                    }`}
                  >
                    {active && (
                      <motion.span
                        layoutId="side-pill"
                        className="absolute inset-0 rounded-xl bg-accent-soft"
                        transition={{ type: "spring", stiffness: 450, damping: 38 }}
                      />
                    )}
                    <span className="relative"><Icon d={l.icon} /></span>
                    <span className="relative flex-1">{l.label}</span>
                    {!!l.badge && l.badge > 0 && (
                      <span className="relative rounded-full bg-danger px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                        {l.badge > 9 ? "9+" : l.badge}
                      </span>
                    )}
                  </Link>
                );
              })}
            </nav>
          </>
        )}

        <Link
          href="/review/new"
          className="press mt-6 rounded-full bg-accent py-2.5 text-center text-sm font-semibold text-paper shadow-lg shadow-accent/25 transition-opacity hover:opacity-90"
        >
          + Review
        </Link>

        <div className="mt-auto pt-6">
          {user ? (
            <div className="flex items-center gap-2.5 rounded-xl px-2 py-1.5">
              <Link href={`/u/${user.username}`} className="flex min-w-0 flex-1 items-center gap-2.5 group">
                <Avatar user={user} size={36} />
                <span className="min-w-0">
                  <span className="block truncate text-sm font-semibold group-hover:text-accent">
                    {user.display_name}
                  </span>
                  <span className="block truncate text-xs text-muted">@{user.username}</span>
                </span>
              </Link>
              <button
                onClick={signOut}
                aria-label="Sign out"
                title="Sign out"
                className="rounded-lg p-2 text-muted transition-colors hover:bg-surface-2 hover:text-danger"
              >
                <Icon d={ICONS.signout} size={17} />
              </button>
            </div>
          ) : (
            <Link
              href="/login"
              className="press flex items-center justify-center gap-2 rounded-full border border-accent py-2.5 text-sm font-medium text-accent transition-colors hover:bg-accent hover:text-paper"
            >
              <Icon d={ICONS.signin} size={16} /> Sign in
            </Link>
          )}
        </div>
      </aside>

      {/* ================= mobile top bar ================= */}
      <header className="sticky top-0 z-30 flex h-13 items-center gap-2 border-b border-line bg-paper/85 px-4 py-2.5 backdrop-blur-md md:hidden">
        <Link href="/" className="flex items-center gap-2 font-display text-lg font-semibold text-accent">
          <img src="/icon.svg" alt="" className="h-8 w-8" />
          LifeReview
        </Link>
        <div className="ml-auto flex items-center gap-1">
          <Link
            href="/search"
            aria-label="Search"
            className="rounded-full p-2 text-muted transition-colors hover:text-ink"
          >
            <Icon d={ICONS.search} size={19} />
          </Link>
          {user ? (
            <Link href="/notifications" aria-label="Notifications" className="relative rounded-full p-2 text-muted hover:text-ink">
              <Icon d={ICONS.bell} size={19} />
              {unread > 0 && (
                <span className="stamp-pop absolute right-0.5 top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[9px] font-bold text-white tabular-nums">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
          ) : (
            <Link href="/login" className="press rounded-full border border-accent px-3.5 py-1.5 text-sm font-medium text-accent">
              Sign in
            </Link>
          )}
        </div>
      </header>

      {/* ================= mobile bottom tabs ================= */}
      <nav
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-paper/90 pb-[env(safe-area-inset-bottom)] backdrop-blur-md md:hidden"
        aria-label="Primary"
      >
        {[
          { href: "/", label: "Feed", icon: ICONS.feed, exact: true },
          { href: "/discover", label: "Discover", icon: ICONS.discover },
          { href: "/review/new", label: "Review", plus: true },
          { href: "/passport", label: "Passport", icon: ICONS.passport },
          user
            ? { href: `/u/${user.username}`, label: "Profile", avatar: true }
            : { href: "/login", label: "Sign in", icon: ICONS.signin },
        ].map((t) => {
          const active = isActive(t.href, "exact" in t ? t.exact : false);
          if ("plus" in t && t.plus)
            return (
              <Link key={t.href} href={t.href} className="flex items-center justify-center py-1.5" aria-label="Write a review">
                <span className="press flex h-11 w-11 -translate-y-3 items-center justify-center rounded-full bg-accent text-2xl font-light text-paper shadow-lg shadow-accent/30">
                  +
                </span>
              </Link>
            );
          return (
            <Link
              key={t.href}
              href={t.href}
              className={`flex flex-col items-center gap-0.5 py-2 text-[10px] transition-colors ${
                active ? "text-accent" : "text-muted"
              }`}
            >
              {"avatar" in t && t.avatar && user ? (
                <Avatar user={user} size={22} className={active ? "ring-2 ring-accent" : ""} />
              ) : (
                "icon" in t && t.icon && <Icon d={t.icon} />
              )}
              {t.label}
            </Link>
          );
        })}
      </nav>
    </>
  );
}
