import { Hono } from "hono";
import type { App } from "../env";
import { requireUser } from "../lib/auth";
import { addXp, recomputeStats } from "../lib/db";
import { fail, newId, nowIso } from "../lib/http";
import { parseCsv, parseDate, roundHalfEven, slugify } from "../lib/text";

const imports = new Hono<App>();

type Row = Record<string, string>;
type Source = { category: string; name: string; rating: string; dates: string[]; extra: (row: Row) => Record<string, unknown> };

const SOURCES: Record<string, Source> = {
  letterboxd: {
    category: "movies", name: "Name", rating: "Rating", dates: ["Watched Date", "Date"],
    extra: (row) => (/^\d{1,4}$/.test(row.Year ?? "") ? { year: Number(row.Year) } : {}),
  },
  goodreads: {
    category: "books", name: "Title", rating: "My Rating", dates: ["Date Read"],
    extra: (row) => (row.Author ? { author: row.Author.slice(0, 300) } : {}),
  },
};
const MAX_BYTES = 2 * 1024 * 1024;
// D1 allows 50 statements per request on the free plan and 2 MB per value.
const MAX_ROWS = 10_000;
const CHUNK = 1_000;

type Entry = { slug: string; name: string; search: string; attributes: string; item_id: string; review_id: string; rating: number; date: string | null };

/** Turns a Letterboxd or Goodreads export into reviews, creating the films and books that are missing. */
imports.post("/imports", requireUser, async (c) => {
  const form = await c.req.formData().catch(() => null);
  const sourceName = String(form?.get("source") ?? "");
  const source = Object.hasOwn(SOURCES, sourceName) ? SOURCES[sourceName] : fail(422, `Unknown source — supported: ${Object.keys(SOURCES).join(", ")}`);
  const file = form?.get("file");
  if (!(file instanceof File)) fail(422, "Send the export as the form field 'file'");
  if (file.size > MAX_BYTES) fail(413, "File too large (max 2 MB)");
  let rows: Row[] | null = null;
  try {
    rows = parseCsv(new TextDecoder("utf-8", { fatal: true }).decode(await file.arrayBuffer()));
  } catch {
    // not UTF-8 text
  }
  if (!rows) fail(422, "Could not parse CSV");
  if (!rows.length) fail(422, "Empty CSV");
  if (rows.length > MAX_ROWS) fail(422, `Too many rows (max ${MAX_ROWS} per file)`);

  const entries = new Map<string, Entry>();
  for (const row of rows) {
    const name = row[source.name]?.trim().slice(0, 200);
    const rawRating = row[source.rating]?.trim();
    const rating = rawRating ? roundHalfEven(Number(rawRating)) : NaN;
    const slug = name && slugify(name);
    // Goodreads writes 0 for books without a rating.
    if (!slug || !(rating >= 1 && rating <= 5) || entries.has(slug)) continue;
    const date = source.dates.map((column) => row[column]?.trim()).find(Boolean) ?? null;
    entries.set(slug, {
      slug, name, search: name.toLowerCase(), attributes: JSON.stringify(source.extra(row)), item_id: newId(), review_id: newId(), rating, date: parseDate(date),
    });
  }

  const db = c.env.DB;
  const userId = c.var.user.id;
  const category = (await db.prepare("SELECT id FROM categories WHERE slug = ?").bind(source.category).first<number>("id")) ?? fail(404, "Unknown category");
  const all = [...entries.values()];
  const chunks = Array.from({ length: Math.ceil(all.length / CHUNK) }, (_, i) => JSON.stringify(all.slice(i * CHUNK, (i + 1) * CHUNK)));
  const field = (name: string) => `e.value ->> '${name}'`;
  const now = nowIso();
  const results = chunks.length ? await db.batch([
    ...chunks.map((chunk) => db.prepare(`INSERT INTO items (id, category_id, slug, name, search, attributes, created_by, created_at)
      SELECT ${field("item_id")}, ?2, ${field("slug")}, ${field("name")}, ${field("search")}, ${field("attributes")}, ?3, ?4 FROM json_each(?1) e
      WHERE true ON CONFLICT DO NOTHING`).bind(chunk, category, userId, now)),
    ...chunks.map((chunk) => db.prepare(`INSERT INTO reviews (id, user_id, item_id, rating, experienced_on, tags, created_at)
      SELECT ${field("review_id")}, ?3, i.id, ${field("rating")}, ${field("date")}, ?4, ?5 FROM json_each(?1) e
      JOIN items i ON i.category_id = ?2 AND i.slug = ${field("slug")} WHERE true ON CONFLICT DO NOTHING`)
      .bind(chunk, category, userId, JSON.stringify(["imported", sourceName]), now)),
  ]) : [];
  const total = (part: typeof results) => part.reduce((sum, result) => sum + result.meta.changes, 0);
  const created = total(results.slice(0, chunks.length));
  const imported = total(results.slice(chunks.length));
  if (imported) {
    await db.batch([
      addXp(db, userId, imported * 10),
      recomputeStats(db, "id IN (SELECT item_id FROM reviews WHERE user_id = ? AND created_at = ?)", userId, now),
    ]);
  }
  return c.json({ source: sourceName, imported, created_items: created, skipped: rows.length - imported }, 201);
});

export default imports;
