import type { D1Database, DurableObjectNamespace, R2Bucket, RateLimit, Rpc } from "@cloudflare/workers-types";

/** What the API uses of the NotificationHub Durable Object. */
export type HubApi = Rpc.DurableObjectBranded & {
  fetch(request: Request): Promise<Response>;
  push(unread: number): Promise<void>;
};

export type Bindings = {
  DB: D1Database;
  MEDIA: R2Bucket;
  HUB: DurableObjectNamespace<HubApi>;
  AUTH_LIMIT: RateLimit;
  WRITE_LIMIT: RateLimit;
  AI_LIMIT: RateLimit;
  /** Required. Signs access tokens; without it nobody can sign in. */
  SECRET_KEY?: string;
  /** Optional: sign in with Google. */
  GOOGLE_CLIENT_ID?: string;
  /** Optional: the AI Copilot. */
  ANTHROPIC_API_KEY?: string;
};

export type UserRow = {
  id: string;
  username: string;
  email: string;
  password_hash: string | null;
  google_sub: string | null;
  token_version: number;
  display_name: string;
  avatar_url: string | null;
  bio: string | null;
  role: "user" | "moderator" | "admin";
  is_verified: number;
  trust_score: number;
  level: number;
  xp: number;
  created_at: string;
  deleted_at: string | null;
};

export type App = { Bindings: Bindings; Variables: { user: UserRow } };
export type OptionalApp = { Bindings: Bindings; Variables: { viewer: UserRow | null } };
