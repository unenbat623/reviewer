"use client";

import Link from "next/link";
import { motion, useReducedMotion } from "motion/react";
import { useMemo, useSyncExternalStore } from "react";
import type { Item } from "@/lib/api";

function subscribeAuth(cb: () => void) {
  window.addEventListener("lr-auth", cb);
  return () => window.removeEventListener("lr-auth", cb);
}

const TILTS = [-7, 4, -2, 8];

export function Hero({ items }: { items: Item[] }) {
  const raw = useSyncExternalStore(
    subscribeAuth,
    () => localStorage.getItem("lr_user"),
    () => null
  );
  const reduced = useReducedMotion();
  const posters = useMemo(() => items.filter((i) => i.image_url).slice(0, 4), [items]);
  if (raw) return null;

  return (
    <section className="relative mb-14 overflow-hidden rounded-3xl border border-line bg-surface">
      <div
        className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full"
        style={{ background: "radial-gradient(closest-side, var(--glow), transparent)" }}
      />
      <div
        className="pointer-events-none absolute -bottom-32 -right-16 h-96 w-96 rounded-full"
        style={{ background: "radial-gradient(closest-side, var(--glow), transparent)" }}
      />
      <div className="relative grid items-center gap-10 p-8 sm:p-12 lg:grid-cols-[1.2fr_1fr]">
        <div>
          <div className="mb-5 inline-flex rotate-[-2deg] items-center rounded border-2 border-accent px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-accent">
            Your Life Passport
          </div>
          <h1
            className="font-display text-5xl leading-[1.02] sm:text-6xl"
            style={{ textWrap: "balance" }}
          >
            Every experience,
            <br />
            <em className="text-accent">stamped.</em>
          </h1>
          <p className="mt-5 max-w-md text-base leading-relaxed text-muted">
            Films, trips, meals, games, books — one place to review everything
            you live through, and a timeline that becomes your story.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/login"
              className="press rounded-full bg-accent px-6 py-3 text-sm font-semibold text-paper shadow-lg shadow-accent/25 transition-opacity hover:opacity-90"
            >
              Start your passport
            </Link>
            <Link
              href="/discover"
              className="press rounded-full border border-line px-6 py-3 text-sm font-medium text-muted transition-colors hover:border-accent hover:text-accent"
            >
              Explore first
            </Link>
          </div>
        </div>

        <div className="relative mx-auto hidden h-72 w-64 sm:block" aria-hidden>
          {posters.map((item, i) => (
            <motion.div
              key={item.id}
              className="absolute overflow-hidden rounded-xl border border-line shadow-2xl"
              style={{
                width: 150,
                left: `${i * 12}%`,
                top: `${(i % 2) * 18 + 4}%`,
                zIndex: i,
                rotate: TILTS[i],
              }}
              initial={reduced ? false : { opacity: 0, y: 30, rotate: 0 }}
              animate={{ opacity: 1, y: 0, rotate: TILTS[i] }}
              transition={{ delay: 0.15 + i * 0.12, type: "spring", stiffness: 200, damping: 22 }}
              whileHover={{ y: -8, zIndex: 20, scale: 1.04 }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.image_url!} alt="" className="aspect-[3/4] w-full object-cover" />
              <span className="absolute bottom-1.5 left-2 right-2 truncate text-[10px] font-semibold text-white [text-shadow:0_1px_4px_rgb(0_0_0/0.8)]">
                {item.stats?.weighted_rating != null && `★ ${item.stats.weighted_rating.toFixed(1)} · `}
                {item.name}
              </span>
              <span className="absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-black/70 to-transparent" style={{ zIndex: -1 }} />
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}
