import { Hono } from "hono";
import type { Context } from "hono";
import { z } from "zod";
import type { App, Bindings, OptionalApp, UserRow } from "../env";
import { optionalUser, requireUser } from "../lib/auth";
import { addXp, notify, recomputeStats } from "../lib/db";
import { fail, limitParam, newId, nowIso, offsetParam, optionalText, query, readBody } from "../lib/http";
import { isOwnMedia } from "../lib/media";
import { PUBLIC_REVIEW, REVIEWS, toReview, toUserOut, userJson, type ReviewRow } from "../lib/shapes";

const reviews = new Hono<App>();

const points = z.array(z.string().trim().min(1).max(200)).max(20).default([]);
const reviewIn = z.object({
  item_id: z.string().max(64),
  rating: z.number().int().min(1).max(5),
  title: optionalText(200),
  body: optionalText(20_000),
  pros: points,
  cons: points,
  tags: z.array(z.string().trim().min(1).max(60)).max(20).default([]),
  photos: z.array(z.string().max(300)).max(6).default([]),
  mood: optionalText(40),
  would_recommend: z.boolean().nullish(),
  experienced_on: z.iso.date().nullish(),
  price_paid: z.number().min(0).max(9_999_999_999).nullish(),
  currency: optionalText(3),
  visibility: z.enum(["public", "friends", "private"]).default("public"),
});
const commentIn = z.object({ body: z.string().trim().min(1).max(4000), parent_id: z.string().max(64).nullish() });

async function readReview(c: Context<App>) {
  const data = await readBody(c, reviewIn);
  if (!data.photos.every((url) => isOwnMedia(c, url))) fail(422, "Upload the photos first");
  return {
    itemId: data.item_id,
    columns: {
      rating: data.rating,
      title: data.title,
      body: data.body,
      search: `${data.title ?? ""}\n${data.body ?? ""}`.toLowerCase(),
      pros: JSON.stringify(data.pros),
      cons: JSON.stringify(data.cons),
      tags: JSON.stringify(data.tags),
      photos: JSON.stringify(data.photos),
      mood: data.mood,
      would_recommend: data.would_recommend == null ? null : Number(data.would_recommend),
      experienced_on: data.experienced_on ?? null,
      price_paid: data.price_paid == null ? null : Math.round(data.price_paid * 100) / 100,
      currency: data.currency,
      visibility: data.visibility,
    },
  };
}

const getReview = async (env: Bindings, id: string) =>
  toReview((await env.DB.prepare(`${REVIEWS} WHERE r.id = ?`).bind(id).first<ReviewRow>()) ?? fail(404, "Review not found"));

type Visible = { user_id: string; item_name: string };

/** Someone else's private review answers exactly like one that does not exist. */
async function visibleReview(env: Bindings, id: string, viewer: UserRow | null): Promise<Visible> {
  const row = await env.DB.prepare(`SELECT r.user_id, i.name AS item_name FROM reviews r JOIN items i ON i.id = r.item_id
    WHERE r.id = ? AND ((${PUBLIC_REVIEW}) OR r.user_id = ?)`).bind(id, viewer?.id ?? "").first<Visible>();
  return row ?? fail(404, "Review not found");
}

reviews.post("/reviews", requireUser, async (c) => {
  const { itemId, columns } = await readReview(c);
  const db = c.env.DB;
  const user = c.var.user;
  const found = await db.prepare("SELECT (SELECT COUNT(*) FROM reviews WHERE user_id = ? AND item_id = items.id) AS mine FROM items WHERE id = ?")
    .bind(user.id, itemId).first<{ mine: number }>();
  if (!found) fail(404, "Item not found");
  const already = "You already reviewed this item — edit it instead";
  if (found.mine) fail(409, already);
  const id = newId();
  const names = Object.keys(columns);
  await db.batch([
    db.prepare(`INSERT INTO reviews (id, user_id, item_id, created_at, ${names.join(", ")}) VALUES (?, ?, ?, ?, ${names.map(() => "?").join(", ")})`)
      .bind(id, user.id, itemId, nowIso(), ...Object.values(columns)),
    addXp(db, user.id, 25),
    recomputeStats(db, "id = ?", itemId),
  ]).catch((error) => {
    if (String(error).includes("UNIQUE")) fail(409, already); // two clicks at once
    throw error;
  });
  return c.json(await getReview(c.env, id), 201);
});

reviews.patch("/reviews/:id", requireUser, async (c) => {
  const { columns } = await readReview(c);
  const db = c.env.DB;
  const id = c.req.param("id");
  const itemId = await db.prepare("SELECT item_id FROM reviews WHERE id = ? AND user_id = ?").bind(id, c.var.user.id).first<string>("item_id");
  if (!itemId) fail(404, "Review not found");
  await db.batch([
    db.prepare(`UPDATE reviews SET ${Object.keys(columns).map((name) => `${name} = ?`).join(", ")}, edited_at = ? WHERE id = ? AND user_id = ?`)
      .bind(...Object.values(columns), nowIso(), id, c.var.user.id),
    recomputeStats(db, "id = ?", itemId),
  ]);
  return c.json(await getReview(c.env, id));
});

reviews.delete("/reviews/:id", requireUser, async (c) => {
  const db = c.env.DB;
  const { id: userId, role } = c.var.user;
  const id = c.req.param("id");
  const itemId = await db.prepare("SELECT item_id FROM reviews WHERE id = ? AND (user_id = ? OR ?)")
    .bind(id, userId, Number(role !== "user")).first<string>("item_id");
  if (!itemId) fail(404, "Review not found");
  await db.batch([db.prepare("DELETE FROM reviews WHERE id = ?").bind(id), recomputeStats(db, "id = ?", itemId)]);
  return c.body(null, 204);
});

reviews.get("/items/:id/reviews", async (c) => {
  const sort = query(c, "sort", z.enum(["top", "recent"]).default("top"));
  const { results } = await c.env.DB.prepare(`${REVIEWS} WHERE r.item_id = ? AND ${PUBLIC_REVIEW}
    ORDER BY ${sort === "top" ? "r.helpful_count DESC, " : ""}r.created_at DESC LIMIT ? OFFSET ?`)
    .bind(c.req.param("id"), query(c, "limit", limitParam(20, 100)), query(c, "offset", offsetParam)).all<ReviewRow>();
  return c.json(results.map(toReview));
});

reviews.post("/reviews/:id/reactions/:kind", requireUser, async (c) => {
  const { id, kind } = c.req.param();
  if (kind !== "like" && kind !== "helpful") fail(422, "kind must be like|helpful");
  const db = c.env.DB;
  const user = c.var.user;
  const review = await visibleReview(c.env, id, user);
  const removed = await db.prepare("DELETE FROM reactions WHERE review_id = ? AND kind = ? AND user_id = ?").bind(id, kind, user.id).run();
  let delta = removed.meta.changes ? -1 : 1;
  if (delta > 0) {
    const added = await db.prepare("INSERT INTO reactions (review_id, kind, user_id, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING")
      .bind(id, kind, user.id, nowIso()).run();
    if (!added.meta.changes) delta = 0; // the same click arrived twice
  }
  await db.batch([
    db.prepare(`UPDATE reviews SET ${kind}_count = (SELECT COUNT(*) FROM reactions WHERE review_id = ?1 AND kind = ?2) WHERE id = ?1`).bind(id, kind),
    // Being helpful to others raises an author's trust, and with it the weight of their ratings.
    db.prepare("UPDATE users SET trust_score = MIN(100, MAX(0, ROUND(trust_score + ?, 1))) WHERE id = ? AND id <> ?")
      .bind(kind === "helpful" ? 0.2 * delta : 0, review.user_id, user.id),
  ]);
  if (delta > 0) await notify(c.env, review.user_id, kind, user.id, { review_id: id, item_name: review.item_name });
  return c.body(null, 204);
});

reviews.post("/reviews/:id/comments", requireUser, async (c) => {
  const data = await readBody(c, commentIn);
  const id = c.req.param("id");
  const user = c.var.user;
  const review = await visibleReview(c.env, id, user);
  if (data.parent_id) {
    const parent = await c.env.DB.prepare("SELECT 1 FROM comments WHERE id = ? AND review_id = ?").bind(data.parent_id, id).first();
    if (!parent) fail(404, "Comment not found");
  }
  const comment = { id: newId(), body: data.body, parent_id: data.parent_id ?? null, created_at: nowIso() };
  await c.env.DB.prepare("INSERT INTO comments (id, review_id, user_id, parent_id, body, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(comment.id, id, user.id, comment.parent_id, comment.body, comment.created_at).run();
  await notify(c.env, review.user_id, "comment", user.id, { review_id: id, item_name: review.item_name, snippet: [...data.body].slice(0, 80).join("") });
  return c.json({ ...comment, user: toUserOut(user) }, 201);
});

const readers = new Hono<OptionalApp>();

readers.get("/reviews/:id/comments", optionalUser, async (c) => {
  const id = c.req.param("id");
  await visibleReview(c.env, id, c.var.viewer);
  const { results } = await c.env.DB.prepare(`SELECT k.id, k.body, k.parent_id, k.created_at, ${userJson("u")} AS user
    FROM comments k JOIN users u ON u.id = k.user_id WHERE k.review_id = ? AND k.status = 'visible' ORDER BY k.created_at, k.rowid`)
    .bind(id).all<{ user: string }>();
  return c.json(results.map((row) => ({ ...row, user: JSON.parse(row.user) })));
});

readers.get("/feed", optionalUser, async (c) => {
  const scope = query(c, "scope", z.enum(["all", "following"]).default("all"));
  const viewer = scope === "following" ? c.var.viewer : null;
  const { results } = await c.env.DB.prepare(`${REVIEWS} WHERE ${PUBLIC_REVIEW}
    AND (?1 IS NULL OR r.user_id IN (SELECT followee_id FROM follows WHERE follower_id = ?1)) ORDER BY r.created_at DESC LIMIT ?2 OFFSET ?3`)
    .bind(viewer?.id ?? null, query(c, "limit", limitParam(20, 50)), query(c, "offset", offsetParam)).all<ReviewRow>();
  return c.json(results.map(toReview));
});

reviews.route("/", readers as unknown as Hono<App>);

export default reviews;
