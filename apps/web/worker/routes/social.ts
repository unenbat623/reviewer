import { Hono } from "hono";
import { z } from "zod";
import type { App, Bindings, OptionalApp } from "../env";
import { optionalUser, requireUser, userFromToken } from "../lib/auth";
import { findUser, notify, pushUnread, unreadCount } from "../lib/db";
import { fail, nowIso, query } from "../lib/http";
import { PUBLIC_REVIEW, REVIEWS, toReview, toUserOut, userJson, type ReviewRow } from "../lib/shapes";

export const socket = new Hono<{ Bindings: Bindings }>();

/** Pushes {"unread": n}. The page sends its token as a subprotocol, because addresses end up in logs. */
socket.get("/ws", async (c) => {
  if (c.req.header("upgrade")?.toLowerCase() !== "websocket") return Response.json({ detail: "Expected a WebSocket" }, { status: 426 });
  const offered = c.req.header("sec-websocket-protocol")?.split(",").map((part) => part.trim());
  const token = offered?.[0] === "lifereview" ? offered[1] : c.req.query("token");
  const user = token ? await userFromToken(c.env, token) : fail(401, "Not authenticated");
  const headers = new Headers(c.req.raw.headers);
  headers.set("x-unread", String(await unreadCount(c.env, user.id)));
  return (await c.env.HUB.getByName(user.id).fetch(new Request("https://hub/", { headers }) as never)) as unknown as Response;
});

export const social = new Hono<App>();

social.get("/me/notifications", requireUser, async (c) => {
  const { results } = await c.env.DB.prepare(`SELECT n.id, n.kind, n.payload, n.read_at, n.created_at, iif(u.id IS NULL, NULL, ${userJson("u")}) AS actor
    FROM notifications n LEFT JOIN users u ON u.id = n.actor_id WHERE n.user_id = ? ORDER BY n.created_at DESC, n.rowid DESC LIMIT 50`)
    .bind(c.var.user.id).all<{ payload: string; actor: string | null }>();
  return c.json({
    unread_count: await unreadCount(c.env, c.var.user.id),
    notifications: results.map((row) => ({ ...row, payload: JSON.parse(row.payload), actor: row.actor && JSON.parse(row.actor) })),
  });
});

social.post("/me/notifications/read", requireUser, async (c) => {
  await c.env.DB.prepare("UPDATE notifications SET read_at = ? WHERE user_id = ? AND read_at IS NULL").bind(nowIso(), c.var.user.id).run();
  await pushUnread(c.env, c.var.user.id); // other open tabs and devices
  return c.body(null, 204);
});

social.post("/users/:username/follow", requireUser, async (c) => {
  const user = c.var.user;
  const target = await findUser(c.env, c.req.param("username"));
  if (target.id === user.id) fail(422, "Cannot follow yourself");
  const removed = await c.env.DB.prepare("DELETE FROM follows WHERE follower_id = ? AND followee_id = ?").bind(user.id, target.id).run();
  if (!removed.meta.changes) {
    const added = await c.env.DB.prepare("INSERT INTO follows (follower_id, followee_id, created_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
      .bind(user.id, target.id, nowIso()).run();
    if (added.meta.changes) await notify(c.env, target.id, "follow", user.id, { username: user.username });
  }
  return c.body(null, 204);
});

/** The signed-in user's own timeline, newest experience first. */
social.get("/me/passport", requireUser, async (c) => {
  const year = query(c, "year", z.coerce.number().int().min(0).max(9999).optional());
  const category = query(c, "category", z.string().max(50).optional());
  const { results } = await c.env.DB.prepare(`${REVIEWS} WHERE r.user_id = ?1 AND r.status = 'published'
    AND (?2 IS NULL OR substr(COALESCE(r.experienced_on, r.created_at), 1, 4) = ?2) AND (?3 IS NULL OR c.slug = ?3)
    ORDER BY COALESCE(r.experienced_on, r.created_at) DESC`)
    .bind(c.var.user.id, year ? String(year) : null, category || null).all<ReviewRow>();
  return c.json(results.map(toReview));
});

const readers = new Hono<OptionalApp>();

readers.get("/users/:username", optionalUser, async (c) => {
  const user = await findUser(c.env, c.req.param("username"));
  const counts = await c.env.DB.prepare(`SELECT (SELECT COUNT(*) FROM reviews WHERE user_id = ?1) AS review_count,
    (SELECT COUNT(*) FROM follows WHERE followee_id = ?1) AS follower_count, (SELECT COUNT(*) FROM follows WHERE follower_id = ?1) AS following_count,
    EXISTS (SELECT 1 FROM follows WHERE follower_id = ?2 AND followee_id = ?1) AS is_following`)
    .bind(user.id, c.var.viewer?.id ?? "").first<Record<string, number>>();
  return c.json({ user: toUserOut(user), ...counts, is_following: Boolean(counts?.is_following) });
});

readers.get("/users/:username/reviews", optionalUser, async (c) => {
  const user = await findUser(c.env, c.req.param("username"));
  const { results } = await c.env.DB.prepare(`${REVIEWS} WHERE r.user_id = ?1 AND r.status = 'published'
    AND ((${PUBLIC_REVIEW}) OR r.user_id = ?2) ORDER BY r.created_at DESC LIMIT 50`)
    .bind(user.id, c.var.viewer?.id ?? "").all<ReviewRow>();
  return c.json(results.map(toReview));
});

social.route("/", readers as unknown as Hono<App>);
