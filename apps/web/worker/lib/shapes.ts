import type { UserRow } from "../env";

/**
 * SQL that builds the JSON the clients expect, so one query returns a review with its author and item.
 * The arguments are table aliases written in our own queries, never input.
 */
export const userJson = (u: string) => `json_object(
  'id', ${u}.id, 'username', ${u}.username, 'display_name', ${u}.display_name, 'avatar_url', ${u}.avatar_url, 'bio', ${u}.bio,
  'is_verified', json(iif(${u}.is_verified, 'true', 'false')), 'trust_score', ${u}.trust_score, 'level', ${u}.level, 'xp', ${u}.xp)`;

export const itemJson = (i: string, c: string) => `json_object(
  'id', ${i}.id, 'slug', ${i}.slug, 'name', ${i}.name, 'description', ${i}.description, 'image_url', ${i}.image_url,
  'attributes', json(${i}.attributes), 'country_code', ${i}.country_code, 'city', ${i}.city, 'lat', ${i}.lat, 'lng', ${i}.lng,
  'category', json_object('id', ${c}.id, 'slug', ${c}.slug, 'name', ${c}.name, 'icon', ${c}.icon, 'parent_id', ${c}.parent_id),
  'stats', json_object('review_count', ${i}.review_count, 'avg_rating', ${i}.avg_rating,
    'weighted_rating', ${i}.weighted_rating, 'rating_histogram', json(${i}.rating_histogram)))`;

export const ITEMS = `SELECT ${itemJson("i", "c")} AS item FROM items i JOIN categories c ON c.id = i.category_id`;

export type Item = {
  id: string;
  slug: string;
  name: string;
  city: string | null;
  country_code: string | null;
  category: { id: number; slug: string; name: string; icon: string | null; parent_id: number | null };
  stats: { review_count: number; avg_rating: number | null; weighted_rating: number | null; rating_histogram: number[] };
} & Record<string, unknown>;

export const toItems = (rows: { item: string }[]) => rows.map((row) => JSON.parse(row.item) as Item);

export const REVIEWS = `SELECT r.id, r.rating, r.title, r.body, r.pros, r.cons, r.tags, r.photos, r.mood, r.would_recommend,
  r.experienced_on, r.price_paid, r.currency, r.visibility, r.helpful_count, r.like_count,
  (SELECT COUNT(*) FROM comments k WHERE k.review_id = r.id AND k.status = 'visible') AS comment_count, r.created_at,
  ${userJson("u")} AS user, ${itemJson("i", "c")} AS item
  FROM reviews r JOIN users u ON u.id = r.user_id JOIN items i ON i.id = r.item_id JOIN categories c ON c.id = i.category_id`;

export const PUBLIC_REVIEW = "r.status = 'published' AND r.visibility = 'public'";

export type ReviewRow = Record<"pros" | "cons" | "tags" | "photos" | "user" | "item", string> & {
  id: string;
  rating: number;
  title: string | null;
  mood: string | null;
  would_recommend: number | null;
  experienced_on: string | null;
  created_at: string;
} & Record<string, unknown>;

export const toReview = (row: ReviewRow) => ({
  ...row,
  pros: JSON.parse(row.pros) as string[],
  cons: JSON.parse(row.cons) as string[],
  tags: JSON.parse(row.tags) as string[],
  photos: JSON.parse(row.photos) as string[],
  would_recommend: row.would_recommend === null ? null : Boolean(row.would_recommend),
  user: JSON.parse(row.user),
  item: JSON.parse(row.item) as Item,
});

export const toUserOut = (row: UserRow) => ({
  id: row.id,
  username: row.username,
  display_name: row.display_name,
  avatar_url: row.avatar_url,
  bio: row.bio,
  is_verified: Boolean(row.is_verified),
  trust_score: row.trust_score,
  level: row.level,
  xp: row.xp,
});
