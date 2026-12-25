import { verifyWithJwks } from "hono/jwt";
import type { Bindings } from "../env";
import { fail } from "./http";

const KEYS_URL = "https://www.googleapis.com/oauth2/v3/certs";

export type GoogleProfile = { sub: string; email: string; name?: string; picture?: string };

export async function verifyGoogleToken(env: Bindings, credential: string): Promise<GoogleProfile> {
  if (!env.GOOGLE_CLIENT_ID) fail(501, "Google Sign-In is not configured (set GOOGLE_CLIENT_ID)");
  const keys = await fetch(KEYS_URL, { signal: AbortSignal.timeout(5_000) })
    .then(async (response) => (response.ok ? ((await response.json()) as { keys: never[] }).keys : null))
    .catch(() => null);
  if (!keys) fail(502, "Could not reach Google. Try again");

  const payload = await verifyWithJwks(credential, {
    keys,
    allowedAlgorithms: ["RS256"],
    verification: { aud: env.GOOGLE_CLIENT_ID, iss: /^(https:\/\/)?accounts\.google\.com$/ },
  }).catch(() => null);
  // A token that Google issued to another site must not open an account here.
  if (!payload || typeof payload.sub !== "string" || payload.aud !== env.GOOGLE_CLIENT_ID || !payload.exp) {
    fail(401, "Invalid Google credential");
  }
  if (typeof payload.email !== "string" || payload.email_verified !== true) fail(401, "Google account has no verified email");
  return {
    sub: payload.sub,
    email: payload.email.toLowerCase(),
    name: typeof payload.name === "string" ? payload.name : undefined,
    picture: typeof payload.picture === "string" ? payload.picture : undefined,
  };
}
