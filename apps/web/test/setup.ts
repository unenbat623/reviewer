import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, beforeEach, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import api from "../worker/api";
import type { Bindings } from "../worker/env";

type Options = { body?: unknown; form?: FormData; token?: string };
export type Account = { token: string; id: string; username: string };

/** Runs the real API against an empty local D1 and R2 that were built by the real migrations. */
export function testApi() {
  const dir = mkdtempSync(join(tmpdir(), "lifereview-test-"));
  let proxy: Awaited<ReturnType<typeof getPlatformProxy<Bindings>>>;

  const t = {
    env: {} as Bindings,
    /** Rate limiters refuse when this is set. */
    limited: false,
    /** What the notification hub was asked to push. */
    pushed: [] as { userId: string; unread: number }[],
    async call(method: string, path: string, options: Options = {}) {
      const response = await api.request(path.startsWith("/media/") ? path : `/v1${path}`, {
        method,
        headers: { ...(options.body !== undefined && { "Content-Type": "application/json" }), ...(options.token && { Authorization: `Bearer ${options.token}` }) },
        body: options.form ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
      }, t.env);
      const text = await response.text();
      let body;
      try {
        body = JSON.parse(text);
      } catch {
        body = text || null;
      }
      return { status: response.status, body, headers: response.headers };
    },
    async register(username: string): Promise<Account> {
      const { body } = await t.call("POST", "/auth/register", { body: { username, email: `${username}@example.com`, password: "strongpass123" } });
      return { token: body.token, id: body.user.id, username };
    },
    async item(category: string, slug: string) {
      return (await t.call("GET", `/items/${category}/${encodeURIComponent(slug)}`)).body;
    },
    async review(by: Account, itemId: string, fields: Record<string, unknown> = {}) {
      return t.call("POST", "/reviews", { token: by.token, body: { item_id: itemId, rating: 5, ...fields } });
    },
  };

  beforeAll(async () => {
    proxy = await getPlatformProxy<Bindings>({ persist: { path: dir }, envFiles: [] });
    for (const file of readdirSync("migrations").sort()) {
      const sql = readFileSync(join("migrations", file), "utf8").replace(/^\s*--.*$/gm, "");
      for (const statement of sql.split(";")) if (statement.trim()) await proxy.env.DB.prepare(statement).run();
    }
  });
  beforeEach(async () => {
    const limiter = { limit: async () => ({ success: !t.limited }) };
    const HUB = { getByName: (userId: string) => ({ push: async (unread: number) => void t.pushed.push({ userId, unread }) }) };
    t.limited = false;
    t.pushed = [];
    t.env = {
      DB: proxy.env.DB, MEDIA: proxy.env.MEDIA, HUB: HUB as never,
      AUTH_LIMIT: limiter, WRITE_LIMIT: limiter, AI_LIMIT: limiter, SECRET_KEY: "s".repeat(32),
    };
    // Back to the migrated state: users take everything they made with them.
    await t.env.DB.batch(["DELETE FROM items WHERE created_by IS NOT NULL", "DELETE FROM battles WHERE created_by IS NOT NULL", "DELETE FROM users",
      "UPDATE items SET review_count = 0, avg_rating = NULL, weighted_rating = NULL, rating_histogram = '[0,0,0,0,0]'"].map((sql) => t.env.DB.prepare(sql)));
  });
  afterAll(async () => {
    vi.unstubAllGlobals();
    await proxy.dispose();
    rmSync(dir, { recursive: true, force: true });
  });
  return t;
}
