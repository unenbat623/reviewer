import { sign } from "hono/jwt";
import { afterEach, describe, expect, it, vi } from "vitest";
import { testApi } from "./setup";

const t = testApi();
afterEach(() => vi.unstubAllGlobals());

describe("accounts", () => {
  it("registers, signs in and edits the profile", async () => {
    const created = await t.call("POST", "/auth/register", { body: { username: " Anu_1 ", email: "Anu@Example.com", password: "strongpass123" } });
    expect(created.status).toBe(201);
    expect(Object.keys(created.body)).toEqual(["token", "user"]);
    expect(created.body.user).toEqual({
      id: expect.any(String), username: "anu_1", display_name: "anu_1", avatar_url: null, bio: null, is_verified: false, trust_score: 50, level: 1, xp: 0,
    });
    const login = await t.call("POST", "/auth/login", { body: { email: "ANU@example.com", password: "strongpass123" } });
    expect(login.status).toBe(200);
    const token = login.body.token;
    const patched = await t.call("PATCH", "/me", { token, body: { display_name: "Ану", bio: "Сайн уу" } });
    expect(patched.body).toMatchObject({ display_name: "Ану", bio: "Сайн уу" });
    expect((await t.call("PATCH", "/me", { token, body: { bio: null } })).body).toMatchObject({ display_name: "Ану", bio: null });
    expect((await t.call("GET", "/me", { token })).body.display_name).toBe("Ану");
  });

  it("refuses bad registrations with the original messages", async () => {
    await t.register("anu");
    const base = { username: "other", email: "other@example.com", password: "strongpass123" };
    const attempt = async (change: object) => t.call("POST", "/auth/register", { body: { ...base, ...change } });
    expect(await attempt({ username: "ANU" })).toMatchObject({ status: 409, body: { detail: "Username or email already taken" } });
    expect((await attempt({ email: "ANU@example.com" })).status).toBe(409);
    expect((await attempt({ username: "a!" })).body.detail).toBe("Username must be 3-30 chars: a-z, 0-9, underscore");
    expect((await attempt({ password: "short" })).status).toBe(422);
    expect((await attempt({ email: "nope" })).body.detail[0].loc).toEqual(["body", "email"]);
  });

  it("answers a wrong password and an unknown email the same way", async () => {
    await t.register("anu");
    const wrong = await t.call("POST", "/auth/login", { body: { email: "anu@example.com", password: "wrong-password" } });
    const unknown = await t.call("POST", "/auth/login", { body: { email: "nobody@example.com", password: "wrong-password" } });
    expect(wrong).toMatchObject({ status: 401, body: { detail: "Invalid email or password" } });
    expect(unknown.body).toEqual(wrong.body);
  });

  it("refuses missing, forged, expired and deleted users' tokens", async () => {
    const anu = await t.register("anu");
    const now = Math.floor(Date.now() / 1000);
    expect((await t.call("GET", "/me")).body.detail).toBe("Not authenticated");
    for (const token of [
      "junk",
      await sign({ sub: anu.id, v: 0, exp: now + 60 }, "x".repeat(32), "HS256"),
      await sign({ sub: anu.id, v: 0, exp: now - 60 }, "s".repeat(32), "HS256"),
      await sign({ sub: anu.id, exp: now + 60 }, "s".repeat(32), "HS256"),
    ]) expect((await t.call("GET", "/me", { token })).status).toBe(401);
    await t.env.DB.prepare("UPDATE users SET deleted_at = 'x' WHERE id = ?").bind(anu.id).run();
    expect((await t.call("GET", "/me", { token: anu.token })).status).toBe(401);
    expect((await t.call("GET", "/users/anu")).status).toBe(404);
  });

  it("fails closed without a secret and creates nothing", async () => {
    t.env.SECRET_KEY = "short";
    expect((await t.call("POST", "/auth/register", { body: { username: "anu", email: "a@example.com", password: "strongpass123" } })).status).toBe(503);
    expect(await t.env.DB.prepare("SELECT COUNT(*) AS n FROM users").first("n")).toBe(0);
    expect((await t.call("GET", "/feed")).status).toBe(200);
  });

  it("limits sign-in attempts and writes", async () => {
    const anu = await t.register("anu");
    t.limited = true;
    expect((await t.call("POST", "/auth/login", { body: { email: "anu@example.com", password: "strongpass123" } })).status).toBe(429);
    expect((await t.call("PATCH", "/me", { token: anu.token, body: { bio: "x" } })).status).toBe(429);
    expect((await t.call("GET", "/me", { token: anu.token })).status).toBe(200);
  });
});

describe("Google sign-in", () => {
  async function google(claims: Record<string, unknown>) {
    const pair = (await crypto.subtle.generateKey(
      { name: "RSASSA-PKCS1-v1_5", modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: "SHA-256" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const jwk = { ...(await crypto.subtle.exportKey("jwk", pair.publicKey)), kid: "k1", alg: "RS256", use: "sig" };
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ keys: [jwk] })));
    const now = Math.floor(Date.now() / 1000);
    const payload = { iss: "https://accounts.google.com", aud: "client-1", sub: "g-1", email: "Anu@example.com", email_verified: true, name: "Anu", iat: now, exp: now + 600, ...claims };
    const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString("base64url");
    const body = `${encode({ alg: "RS256", typ: "JWT", kid: "k1" })}.${encode(payload)}`;
    const signature = await crypto.subtle.sign("RSASSA-PKCS1-v1_5", pair.privateKey, new TextEncoder().encode(body));
    return t.call("POST", "/auth/google", { body: { credential: `${body}.${Buffer.from(signature).toString("base64url")}` } });
  }

  it("says so when it is not configured", async () => {
    expect((await t.call("GET", "/auth/config")).body).toEqual({ google_client_id: null, copilot: false });
    expect(await google({})).toMatchObject({ status: 501, body: { detail: "Google Sign-In is not configured (set GOOGLE_CLIENT_ID)" } });
  });

  it("creates one account per Google user, with a free username", async () => {
    t.env.GOOGLE_CLIENT_ID = "client-1";
    await t.call("POST", "/auth/register", { body: { username: "anu", email: "someone@example.com", password: "strongpass123" } });
    const first = await google({ picture: "https://lh3.googleusercontent.com/a" });
    expect(first.body.user).toMatchObject({ username: "anu2", display_name: "Anu", is_verified: true, avatar_url: "https://lh3.googleusercontent.com/a" });
    expect((await google({})).body.user.id).toBe(first.body.user.id);
    expect((await google({ sub: "g-2", email: "a@example.com" })).body.user.username).toBe("user_a");
  });

  it("refuses tokens for other sites, other issuers, expired ones and unverified addresses", async () => {
    t.env.GOOGLE_CLIENT_ID = "client-1";
    for (const claims of [{ aud: "client-2" }, { iss: "https://evil.example" }, { exp: 1 }, { email_verified: false }]) {
      expect((await google(claims)).status).toBe(401);
    }
    expect((await t.call("POST", "/auth/google", { body: { credential: "a.b.c" } })).status).toBe(401);
  });

  it("ends the password and sessions of whoever registered the address first", async () => {
    t.env.GOOGLE_CLIENT_ID = "client-1";
    const squatter = await t.register("anu");
    const owner = await google({});
    expect(owner.body.user.id).toBe(squatter.id);
    expect((await t.call("GET", "/me", { token: squatter.token })).status).toBe(401);
    expect((await t.call("POST", "/auth/login", { body: { email: "anu@example.com", password: "strongpass123" } })).status).toBe(401);
    expect((await t.call("GET", "/me", { token: owner.body.token })).status).toBe(200);
  });
});
