import type { D1Database, D1PreparedStatement } from "@cloudflare/workers-types";
import type { Bindings, UserRow } from "../env";
import { fail, newId, nowIso } from "./http";

export const addXp = (db: D1Database, userId: string, xp: number) =>
  db.prepare("UPDATE users SET xp = xp + ?1, level = 1 + (xp + ?1) / 500 WHERE id = ?2").bind(xp, userId);

/**
 * Rebuilds the rating of the items that match `where`: a mean weighted by each author's trust, pulled
 * towards the global average (10 votes of 3.6) so a handful of reviews cannot top the rankings.
 */
export const recomputeStats = (db: D1Database, where: string, ...values: unknown[]): D1PreparedStatement =>
  db.prepare(`UPDATE items SET (review_count, avg_rating, weighted_rating, rating_histogram) = (
    SELECT COUNT(*), ROUND(AVG(r.rating), 2),
      iif(COUNT(*) = 0, NULL, ROUND((SUM(r.rating * MAX(u.trust_score, 1) / 100.0) + 36.0) / (SUM(MAX(u.trust_score, 1) / 100.0) + 10), 3)),
      json_array(COUNT(*) FILTER (WHERE r.rating = 1), COUNT(*) FILTER (WHERE r.rating = 2), COUNT(*) FILTER (WHERE r.rating = 3),
        COUNT(*) FILTER (WHERE r.rating = 4), COUNT(*) FILTER (WHERE r.rating = 5))
    FROM reviews r JOIN users u ON u.id = r.user_id
    WHERE r.item_id = items.id AND r.status = 'published' AND r.visibility = 'public')
    WHERE ${where}`).bind(...values);

export async function findUser(env: Bindings, username: string): Promise<UserRow> {
  const user = await env.DB.prepare("SELECT * FROM users WHERE username = ? AND deleted_at IS NULL")
    .bind(username.toLowerCase()).first<UserRow>();
  return user ?? fail(404, "User not found");
}

export const unreadCount = async (env: Bindings, userId: string) =>
  (await env.DB.prepare("SELECT COUNT(*) AS n FROM notifications WHERE user_id = ? AND read_at IS NULL").bind(userId).first<number>("n")) ?? 0;

/** Tells the user's open tabs how many notifications are unread. The page polls too, so a failure only costs time. */
export async function pushUnread(env: Bindings, userId: string) {
  try {
    await env.HUB.getByName(userId).push(await unreadCount(env, userId));
  } catch (error) {
    console.error("Notification push failed", error);
  }
}

/** Does nothing when people act on their own content. */
export async function notify(env: Bindings, userId: string, kind: string, actorId: string, payload: Record<string, unknown>) {
  if (userId === actorId) return;
  await env.DB.prepare("INSERT INTO notifications (id, user_id, kind, actor_id, payload, created_at) VALUES (?, ?, ?, ?, ?, ?)")
    .bind(newId(), userId, kind, actorId, JSON.stringify(payload), nowIso()).run();
  await pushUnread(env, userId);
}
