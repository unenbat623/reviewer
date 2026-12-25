import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { sign, verify } from "hono/jwt";
import type { App, Bindings, OptionalApp, UserRow } from "../env";
import { fail } from "./http";

const TOKEN_DAYS = 7;

/** Fails closed: there is no fallback secret. */
function secretKey(env: Bindings): string {
  if (!env.SECRET_KEY || env.SECRET_KEY.length < 32) {
    console.error("SECRET_KEY is missing or shorter than 32 characters");
    fail(503, "Sign-in is not configured on this server (set SECRET_KEY)");
  }
  return env.SECRET_KEY;
}

/** Call before creating an account, so that a missing secret leaves nothing behind. */
export const requireSecret = (env: Bindings) => void secretKey(env);

export function createToken(env: Bindings, user: UserRow) {
  const now = Math.floor(Date.now() / 1000);
  return sign({ sub: user.id, v: user.token_version, iat: now, exp: now + TOKEN_DAYS * 86_400 }, secretKey(env), "HS256");
}

export async function userFromToken(env: Bindings, token: string): Promise<UserRow> {
  const payload = await verify(token, secretKey(env), "HS256").catch(() => null);
  if (!payload) fail(401, "Invalid or expired token");
  const user = await env.DB.prepare("SELECT * FROM users WHERE id = ? AND deleted_at IS NULL").bind(String(payload.sub)).first<UserRow>();
  if (!user) fail(401, "User not found");
  if (payload.v !== user.token_version) fail(401, "Invalid or expired token");
  return user;
}

const bearer = (c: Context) => c.req.header("Authorization")?.match(/^Bearer (.+)$/i)?.[1];

/** Every change by a signed-in user counts towards the write limit. */
export const requireUser = createMiddleware<App>(async (c, next) => {
  const token = bearer(c);
  if (!token) fail(401, "Not authenticated");
  const user = await userFromToken(c.env, token);
  if (c.req.method !== "GET" && !(await c.env.WRITE_LIMIT.limit({ key: user.id })).success) tooMany();
  c.set("user", user);
  await next();
});

/** For public pages that show a little more to the signed-in reader. A bad token reads as "signed out". */
export const optionalUser = createMiddleware<OptionalApp>(async (c, next) => {
  const token = bearer(c);
  c.set("viewer", token ? await userFromToken(c.env, token).catch(() => null) : null);
  await next();
});

export const tooMany = () => fail(429, "Too many requests. Wait a minute and try again");

/** Slows down password guessing and mass sign-ups. Counts each action separately per address. */
export async function limitAuth(c: Context<App>, action: string) {
  const { success } = await c.env.AUTH_LIMIT.limit({ key: `${action}:${c.req.header("cf-connecting-ip") ?? "local"}` });
  if (!success) tooMany();
}
