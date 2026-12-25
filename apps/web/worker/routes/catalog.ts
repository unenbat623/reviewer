import { Hono } from "hono";
import { z } from "zod";
import type { App } from "../env";
import { requireUser } from "../lib/auth";
import { fail, limitParam, newId, nowIso, offsetParam, optionalText, query, readBody } from "../lib/http";
import { ITEMS, PUBLIC_REVIEW, REVIEWS, toItems, toReview, type ReviewRow } from "../lib/shapes";
import { slugify } from "../lib/text";

const catalog = new Hono<App>();

const text = z.string().max(200);
const newItem = z.object({
  category_slug: z.string().max(50),
  name: z.string().trim().min(1).max(200),
  description: optionalText(4000),
  attributes: z.record(z.string().max(60), z.union([z.string().max(300), z.number(), z.boolean(), z.null()]))
    .refine((value) => Object.keys(value).length <= 30, "At most 30 attributes").default({}),
  city: optionalText(80),
  country_code: z.string().regex(/^[A-Za-z]{2}$/).transform((code) => code.toUpperCase()).nullish(),
});

const ORDER = {
  top: "i.weighted_rating DESC NULLS LAST, i.rowid",
  reviews: "i.review_count DESC, i.rowid",
  recent: "i.created_at DESC, i.rowid DESC",
};

catalog.get("/categories", async (c) => {
  const { results } = await c.env.DB.prepare("SELECT id, slug, name, icon, parent_id FROM categories ORDER BY id").all();
  return c.json(results);
});

catalog.get("/search", async (c) => {
  const needle = query(c, "q", text).toLowerCase();
  const limit = query(c, "limit", limitParam(10, 25));
  const [items, reviews] = await c.env.DB.batch([
    c.env.DB.prepare(`${ITEMS} WHERE i.status = 'active' AND instr(i.search, ?) ORDER BY i.review_count DESC, i.rowid LIMIT ?`).bind(needle, limit),
    c.env.DB.prepare(`${REVIEWS} WHERE ${PUBLIC_REVIEW} AND instr(r.search, ?) ORDER BY r.helpful_count DESC, r.created_at DESC LIMIT ?`)
      .bind(needle, limit),
  ]);
  return c.json({ items: toItems(items.results as { item: string }[]), reviews: (reviews.results as ReviewRow[]).map(toReview) });
});

catalog.get("/items", async (c) => {
  const category = query(c, "category", text.optional());
  const needle = query(c, "q", text.optional())?.toLowerCase();
  const sort = query(c, "sort", z.enum(["top", "recent", "reviews"]).default("top"));
  const { results } = await c.env.DB.prepare(`${ITEMS} WHERE i.status = 'active' AND (?1 IS NULL OR c.slug = ?1)
    AND (?2 IS NULL OR instr(i.search, ?2)) ORDER BY ${ORDER[sort]} LIMIT ?3 OFFSET ?4`)
    .bind(category || null, needle || null, query(c, "limit", limitParam(24, 100)), query(c, "offset", offsetParam)).all<{ item: string }>();
  return c.json(toItems(results));
});

catalog.get("/items/:category/:slug", async (c) => {
  const row = await c.env.DB.prepare(`${ITEMS} WHERE c.slug = ? AND i.slug = ?`)
    .bind(c.req.param("category"), c.req.param("slug")).all<{ item: string }>();
  return c.json(toItems(row.results)[0] ?? fail(404, "Item not found"));
});

catalog.post("/items", requireUser, async (c) => {
  const data = await readBody(c, newItem);
  const category = await c.env.DB.prepare("SELECT id FROM categories WHERE slug = ?").bind(data.category_slug).first<number>("id");
  if (category === null) fail(404, "Unknown category");
  const slug = slugify(data.name) || fail(422, "The name needs at least one letter or digit");
  const id = newId();
  const { meta } = await c.env.DB.prepare(`INSERT INTO items (id, category_id, slug, name, search, description, attributes, city, country_code, created_by, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING`)
    .bind(id, category, slug, data.name, data.name.toLowerCase(), data.description, JSON.stringify(data.attributes), data.city,
      data.country_code ?? null, c.var.user.id, nowIso()).run();
  if (!meta.changes) fail(409, "Item already exists in this category");
  const { results } = await c.env.DB.prepare(`${ITEMS} WHERE i.id = ?`).bind(id).all<{ item: string }>();
  return c.json(toItems(results)[0], 201);
});

export default catalog;
