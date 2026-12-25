import { Hono } from "hono";
import { z } from "zod";
import type { App, UserRow } from "../env";
import { createToken, limitAuth, requireSecret, requireUser } from "../lib/auth";
import { verifyGoogleToken } from "../lib/google";
import { fail, newId, nowIso, optionalText, readBody } from "../lib/http";
import { isOwnMedia } from "../lib/media";
import { hashPassword, verifyPassword } from "../lib/password";
import { toUserOut } from "../lib/shapes";

const auth = new Hono<App>();

const email = z.email().max(255).transform((value) => value.toLowerCase());
const register = z.object({ username: z.string().max(100), email, password: z.string().min(8).max(128), display_name: optionalText(80) });
const login = z.object({ email, password: z.string().max(128) });
const google = z.object({ credential: z.string().max(8192) });
const profile = z.object({
  display_name: z.string().trim().min(1).max(80).optional(),
  bio: z.string().max(500).nullable().optional(),
  avatar_url: z.string().max(1000).nullable().optional(),
});

auth.post("/auth/register", async (c) => {
  await limitAuth(c, "register");
  const data = await readBody(c, register);
  const username = data.username.toLowerCase().trim();
  if (!/^[a-z0-9_]{3,30}$/.test(username)) fail(422, "Username must be 3-30 chars: a-z, 0-9, underscore");
  requireSecret(c.env);
  const user = await c.env.DB.prepare(`INSERT INTO users (id, username, email, password_hash, display_name, created_at)
    VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING *`)
    .bind(newId(), username, data.email, await hashPassword(data.password), data.display_name ?? username, nowIso()).first<UserRow>();
  if (!user) fail(409, "Username or email already taken");
  return c.json({ token: await createToken(c.env, user), user: toUserOut(user) }, 201);
});

auth.post("/auth/login", async (c) => {
  await limitAuth(c, "login");
  const data = await readBody(c, login);
  requireSecret(c.env);
  const user = await c.env.DB.prepare("SELECT * FROM users WHERE email = ? AND deleted_at IS NULL").bind(data.email).first<UserRow>();
  if (!(await verifyPassword(data.password, user?.password_hash)) || !user) fail(401, "Invalid email or password");
  return c.json({ token: await createToken(c.env, user), user: toUserOut(user) });
});

auth.post("/auth/google", async (c) => {
  await limitAuth(c, "google");
  const { credential } = await readBody(c, google);
  requireSecret(c.env);
  const profile = await verifyGoogleToken(c.env, credential);
  const db = c.env.DB;
  const picture = profile.picture ?? null;

  let user = await db.prepare("UPDATE users SET avatar_url = COALESCE(avatar_url, ?) WHERE google_sub = ? RETURNING *")
    .bind(picture, profile.sub).first<UserRow>();
  // First Google sign-in for an address that registered with a password. Nobody ever proved that the address was
  // theirs, so the old password and sessions end here: otherwise whoever registered it first could read along.
  user ??= await db.prepare(`UPDATE users SET google_sub = ?, password_hash = NULL, token_version = token_version + 1, is_verified = 1,
    avatar_url = COALESCE(avatar_url, ?) WHERE email = ? AND google_sub IS NULL RETURNING *`)
    .bind(profile.sub, picture, profile.email).first<UserRow>();
  if (!user) {
    const local = profile.email.split("@")[0];
    let stem = local.replace(/[^a-z0-9_]/g, "").slice(0, 24) || "user";
    if (stem.length < 3) stem = `user_${stem}`;
    // One query finds the first free name, and the UNIQUE columns guard against two sign-ups at once.
    user = await db.prepare(`WITH RECURSIVE n(k) AS (SELECT 1 UNION ALL SELECT k + 1 FROM n WHERE k < 5000)
      INSERT INTO users (id, username, email, google_sub, display_name, avatar_url, is_verified, created_at)
      SELECT ?1, ?2 || iif(k = 1, '', k), ?3, ?4, ?5, ?6, 1, ?7 FROM n
      WHERE NOT EXISTS (SELECT 1 FROM users WHERE username = ?2 || iif(k = 1, '', k)) ORDER BY k LIMIT 1
      ON CONFLICT DO NOTHING RETURNING *`)
      .bind(newId(), stem, profile.email, profile.sub, (profile.name || local).slice(0, 80), picture, nowIso()).first<UserRow>();
  }
  if (!user) fail(409, "Username or email already taken");
  if (user.deleted_at) fail(401, "User not found");
  return c.json({ token: await createToken(c.env, user), user: toUserOut(user) });
});

/** Public capabilities: the pages use this to show or hide optional features. */
auth.get("/auth/config", (c) =>
  c.json({ google_client_id: c.env.GOOGLE_CLIENT_ID || null, copilot: Boolean(c.env.ANTHROPIC_API_KEY) }));

auth.get("/me", requireUser, (c) => c.json(toUserOut(c.var.user)));

auth.patch("/me", requireUser, async (c) => {
  const data = await readBody(c, profile);
  const old = c.var.user;
  if (data.avatar_url && data.avatar_url !== old.avatar_url && !isOwnMedia(c, data.avatar_url)) fail(422, "Upload the picture first");
  const user = await c.env.DB.prepare("UPDATE users SET display_name = ?, bio = ?, avatar_url = ? WHERE id = ? RETURNING *")
    .bind(data.display_name ?? old.display_name, data.bio === undefined ? old.bio : data.bio || null,
      data.avatar_url === undefined ? old.avatar_url : data.avatar_url || null, old.id).first<UserRow>();
  return c.json(toUserOut(user ?? fail(401, "User not found")));
});

export default auth;
