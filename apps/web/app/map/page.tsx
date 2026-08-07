"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { API_URL, authHeaders, type Item } from "@/lib/api";
import { PageSkeleton } from "@/components/Skeleton";

type MapPin = { item: Item; rating: number; experienced_on: string | null };
type MapData = { pins: MapPin[]; countries: number; cities: number; places: number };

/* World map assembled from zoom-2 OSM tiles (4×4 grid, 1024px world),
   cropped to ~72°N…58°S. Same Mercator math as MapCard. */
const WORLD = 1024;
const CROP_TOP = 212;
const CROP_H = 504;

function project(lat: number, lng: number) {
  const x = ((lng + 180) / 360) * WORLD;
  const rad = (lat * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(rad) + 1 / Math.cos(rad)) / Math.PI) / 2) * WORLD;
  return { x, y: y - CROP_TOP };
}

export default function MapPage() {
  const [data, setData] = useState<MapData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch(`${API_URL}/me/map`, { headers: authHeaders() })
      .then(async (r) => {
        if (!r.ok) throw new Error(r.status === 401 ? "Sign in to see your travel map." : "Failed to load");
        setData(await r.json());
      })
      .catch((e) => setError(e.message));
  }, []);

  if (error)
    return (
      <p className="text-center text-sm text-muted">
        {error} <Link href="/login" className="text-accent underline">Sign in</Link>
      </p>
    );
  if (!data) return <PageSkeleton />;

  return (
    <div>
      <h1 className="mb-1 font-display text-3xl">Travel Map</h1>
      <p className="mb-6 text-sm text-muted">Every place you've reviewed, pinned on the world.</p>

      <div className="rise mb-6 grid grid-cols-3 gap-3">
        {[
          { label: "places", value: data.places },
          { label: "cities", value: data.cities },
          { label: "countries", value: data.countries },
        ].map((t, i) => (
          <div key={t.label} className="rounded-xl border border-line bg-surface p-4 text-center"
            style={{ animationDelay: `${i * 60}ms` }}>
            <div className="font-display text-2xl tabular-nums text-accent">{t.value}</div>
            <div className="text-[11px] uppercase tracking-wider text-muted">{t.label}</div>
          </div>
        ))}
      </div>

      <div className="rise overflow-x-auto rounded-2xl border border-line bg-surface" style={{ animationDelay: "120ms" }}>
        <div className="relative mx-auto" style={{ width: WORLD, height: CROP_H }}>
          <div className="absolute" style={{ top: -CROP_TOP }}>
            {Array.from({ length: 16 }, (_, i) => {
              const tx = i % 4, ty = Math.floor(i / 4);
              return (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  key={i}
                  src={`https://tile.openstreetmap.org/2/${tx}/${ty}.png`}
                  alt=""
                  loading="lazy"
                  width={256}
                  height={256}
                  className="absolute max-w-none opacity-90"
                  style={{ left: tx * 256, top: ty * 256 }}
                />
              );
            })}
          </div>
          {data.pins.map((p, i) => {
            if (p.item.lat == null || p.item.lng == null) return null;
            const { x, y } = project(p.item.lat, p.item.lng);
            return (
              <Link
                key={p.item.id}
                href={`/i/${p.item.category.slug}/${p.item.slug}`}
                className="stamp-pop group absolute z-10"
                style={{ left: x, top: y, animationDelay: `${300 + i * 120}ms` }}
                aria-label={p.item.name}
              >
                <span className="block h-4 w-4 -translate-x-1/2 -translate-y-full rotate-45 rounded-full rounded-br-none border-2 border-white bg-accent shadow-md transition-transform group-hover:scale-125" />
                <span className="pointer-events-none absolute bottom-5 left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-md bg-ink px-2 py-1 text-[11px] font-medium text-paper opacity-0 shadow-lg transition-opacity group-hover:opacity-100">
                  {p.item.name} · {"★".repeat(p.rating)}
                </span>
              </Link>
            );
          })}
          <span className="absolute bottom-1 right-2 text-[10px] text-muted">© OpenStreetMap</span>
        </div>
      </div>

      <ol className="mt-6 grid gap-2 sm:grid-cols-2">
        {data.pins.map((p) => (
          <li key={p.item.id} className="flex items-center gap-3 rounded-lg border border-line bg-surface px-3 py-2">
            <span className="relative block h-10 w-10 shrink-0 overflow-hidden rounded-md bg-accent-soft">
              {p.item.image_url ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={p.item.image_url} alt="" loading="lazy" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center">{p.item.category.icon}</span>
              )}
            </span>
            <div className="min-w-0 flex-1">
              <Link href={`/i/${p.item.category.slug}/${p.item.slug}`}
                className="block truncate text-sm font-medium hover:text-accent">
                {p.item.name}
              </Link>
              <span className="text-xs text-muted">
                {p.item.city}{p.item.country_code && `, ${p.item.country_code}`}
                {p.experienced_on && ` · ${p.experienced_on}`}
              </span>
            </div>
            <span className="text-xs text-gold">{"★".repeat(p.rating)}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
