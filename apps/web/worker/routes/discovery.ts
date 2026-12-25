import { Hono } from "hono";
import type { App, Bindings } from "../env";
import { requireUser } from "../lib/auth";
import { findUser } from "../lib/db";
import { itemJson, PUBLIC_REVIEW, type Item } from "../lib/shapes";
import { mostCommon, round2, roundHalfEven } from "../lib/text";

const discovery = new Hono<App>();

type TasteRow = { rating: number; mood: string | null; price_paid: number | null; currency: string | null; slug: string; name: string; icon: string | null };

async function taste(env: Bindings, userId: string, publicOnly: boolean) {
  const { results } = await env.DB.prepare(`SELECT r.rating, r.mood, r.price_paid, r.currency, c.slug, c.name, c.icon
    FROM reviews r JOIN items i ON i.id = r.item_id JOIN categories c ON c.id = i.category_id
    WHERE r.user_id = ? AND ${publicOnly ? PUBLIC_REVIEW : "r.status = 'published'"} ORDER BY r.created_at`).bind(userId).all<TasteRow>();
  const mean = (rows: TasteRow[]) => rows.reduce((sum, row) => sum + row.rating, 0) / rows.length;
  const spend: Record<string, number> = {};
  if (!publicOnly) { // money is private
    for (const row of results) if (row.price_paid && row.currency) spend[row.currency] = round2((spend[row.currency] ?? 0) + row.price_paid);
  }
  return {
    categories: [...Map.groupBy(results, (row) => row.slug).values()]
      .map((rows) => ({ slug: rows[0].slug, name: rows[0].name, icon: rows[0].icon, count: rows.length, avg_rating: round2(mean(rows)) }))
      .sort((a, b) => b.count - a.count),
    top_moods: mostCommon(results.flatMap((row) => (row.mood ? [row.mood.toLowerCase()] : [])), 4).map(([mood]) => mood),
    generosity: results.length ? round2(mean(results) - 3.5) : 0, // compared with a neutral 3.5
    total_reviews: results.length,
    spend,
  };
}

discovery.get("/me/taste", requireUser, async (c) => c.json(await taste(c.env, c.var.user.id, false)));
discovery.get("/users/:username/taste", async (c) => c.json(await taste(c.env, (await findUser(c.env, c.req.param("username"))).id, true)));

type Pick = { item: string; score: number; likes_category: number; fan: string | null; fan_rating: number | null };

/** Rating, plus a bonus for categories the user loves and for items that people they follow loved. */
discovery.get("/me/recommendations", requireUser, async (c) => {
  const { results } = await c.env.DB.prepare(`WITH mine AS (
      SELECT i.category_id, AVG(r.rating) AS mean FROM reviews r JOIN items i ON i.id = r.item_id WHERE r.user_id = ?1 GROUP BY i.category_id),
    loved AS (SELECT r.item_id, u.display_name AS name, r.rating, MAX(r.created_at) FROM follows f JOIN reviews r ON r.user_id = f.followee_id
      JOIN users u ON u.id = r.user_id WHERE f.follower_id = ?1 AND r.rating >= 4 AND ${PUBLIC_REVIEW} GROUP BY r.item_id)
    SELECT ${itemJson("i", "c")} AS item, COALESCE(mine.mean >= 4, 0) AS likes_category, loved.name AS fan, loved.rating AS fan_rating,
      ROUND(COALESCE(i.weighted_rating, 3.3) + iif(mine.mean >= 4, 0.5, 0) + iif(loved.item_id IS NULL, 0, 0.8), 2) AS score
    FROM items i JOIN categories c ON c.id = i.category_id LEFT JOIN mine ON mine.category_id = i.category_id LEFT JOIN loved ON loved.item_id = i.id
    WHERE i.status = 'active' AND NOT EXISTS (SELECT 1 FROM reviews WHERE user_id = ?1 AND item_id = i.id)
    ORDER BY score DESC, i.rowid LIMIT 12`).bind(c.var.user.id).all<Pick>();
  return c.json(results.map((row) => {
    const item = JSON.parse(row.item) as Item;
    const reason = row.fan ? `${row.fan} rated it ${row.fan_rating}★`
      : row.likes_category ? `Because you rate ${item.category.name.toLowerCase()} highly`
      : item.stats.review_count ? "Highly rated worldwide" : "Be the first to review it";
    return { item, reason, score: row.score };
  }));
});

type Said = { pros: string; cons: string; would_recommend: number | null; helpful_count: number; quote: string | null; author: string };

const capitalize = (value: string) => value.trim().charAt(0).toUpperCase() + value.trim().slice(1).toLowerCase();

/** "What people say": counted from the public reviews, nothing is generated. */
discovery.get("/items/:id/digest", async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT r.pros, r.cons, r.would_recommend, r.helpful_count, substr(r.body, 1, 200) AS quote, u.display_name AS author
    FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.item_id = ? AND ${PUBLIC_REVIEW} ORDER BY r.created_at`).bind(c.req.param("id")).all<Said>();
  const top = (field: "pros" | "cons") => mostCommon(results.flatMap((row) => (JSON.parse(row[field]) as string[]).map(capitalize)), 4);
  const votes = results.flatMap((row) => (row.would_recommend === null ? [] : [row.would_recommend]));
  let best: Said | undefined;
  for (const row of results) if (row.quote && (!best || row.helpful_count > best.helpful_count)) best = row;
  return c.json({
    top_pros: top("pros"),
    top_cons: top("cons"),
    recommend_pct: votes.length ? roundHalfEven((100 * votes.reduce((sum, vote) => sum + vote, 0)) / votes.length) : null,
    quote: best?.quote ?? null,
    quote_author: best?.author ?? null,
  });
});

discovery.get("/me/map", requireUser, async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT ${itemJson("i", "c")} AS item, r.rating, r.experienced_on
    FROM reviews r JOIN items i ON i.id = r.item_id JOIN categories c ON c.id = i.category_id
    WHERE r.user_id = ? AND r.status = 'published' AND i.lat IS NOT NULL ORDER BY r.created_at`)
    .bind(c.var.user.id).all<{ item: string; rating: number; experienced_on: string | null }>();
  const pins = results.map((row) => ({ ...row, item: JSON.parse(row.item) as Item }));
  const distinct = (values: (string | null)[]) => new Set(values.filter(Boolean)).size;
  return c.json({
    pins,
    countries: distinct(pins.map((pin) => pin.item.country_code)),
    cities: distinct(pins.map((pin) => pin.item.city)),
    places: pins.length,
  });
});

export default discovery;
