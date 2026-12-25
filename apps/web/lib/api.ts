/** The API is served by the same Worker as the pages. */
export const API_URL = "/v1";

export type Category = { id: number; slug: string; name: string; icon: string | null };
export type Stats = {
  review_count: number;
  avg_rating: number | null;
  weighted_rating: number | null;
  rating_histogram: number[];
};
export type Item = {
  id: string;
  slug: string;
  name: string;
  description: string | null;
  image_url: string | null;
  attributes: Record<string, unknown>;
  city: string | null;
  country_code: string | null;
  lat: number | null;
  lng: number | null;
  category: Category;
  stats: Stats | null;
};
export type User = {
  id: string;
  username: string;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  is_verified: boolean;
  trust_score: number;
  level: number;
  xp: number;
};
export type Review = {
  id: string;
  rating: number;
  title: string | null;
  body: string | null;
  pros: string[];
  cons: string[];
  tags: string[];
  photos: string[];
  mood: string | null;
  would_recommend: boolean | null;
  experienced_on: string | null;
  price_paid: number | null;
  currency: string | null;
  visibility: string;
  helpful_count: number;
  like_count: number;
  comment_count: number;
  created_at: string;
  user: User;
  item: Item;
};
export type Profile = {
  user: User;
  review_count: number;
  follower_count: number;
  following_count: number;
  is_following: boolean;
};

export type CollectionEntry = {
  item: Item;
  note: string | null;
  status: "todo" | "done";
  position: number;
  added_at: string;
};
export type Collection = {
  id: string;
  title: string;
  description: string | null;
  kind: "collection" | "bucket_list";
  visibility: "public" | "private";
  created_at: string;
  user: User;
  entry_count: number;
  done_count: number;
  entries?: CollectionEntry[];
};

/** The API answers with a sentence, or with a list of invalid fields. */
export function errorText(data: { detail?: unknown }, fallback: string): string {
  if (typeof data.detail === "string") return data.detail;
  const issue = Array.isArray(data.detail) ? (data.detail[0] as { loc?: unknown[]; msg?: string }) : undefined;
  return issue?.msg ? `${String(issue.loc?.[1] ?? "").replaceAll("_", " ")}: ${issue.msg}` : fallback;
}

export async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, { cache: "no-store", ...init });
  if (!res.ok) {
    throw new Error(errorText(await res.json().catch(() => ({})), `Request failed (${res.status})`));
  }
  return res.status === 204 ? (undefined as T) : res.json();
}

export function authHeaders(): Record<string, string> {
  if (typeof window === "undefined") return {};
  const token = localStorage.getItem("lr_token");
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export function currentUser(): User | null {
  if (typeof window === "undefined") return null;
  const raw = localStorage.getItem("lr_user");
  return raw ? (JSON.parse(raw) as User) : null;
}
