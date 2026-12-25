import { Hono } from "hono";
import { z } from "zod";
import type { App, Bindings, OptionalApp } from "../env";
import { optionalUser, requireUser } from "../lib/auth";
import { findUser } from "../lib/db";
import { fail, newId, nowIso, optionalText, readBody } from "../lib/http";
import { itemJson, userJson } from "../lib/shapes";

const collections = new Hono<App>();

const collectionIn = z.object({
  title: z.string().trim().min(1).max(120),
  description: optionalText(2000),
  kind: z.enum(["collection", "bucket_list"]).default("collection"),
  visibility: z.enum(["public", "private"]).default("public"),
});
const entryIn = z.object({ item_id: z.string().max(64), note: optionalText(1000) });
const entryPatch = z.object({ status: z.enum(["todo", "done"]).nullish(), note: z.string().max(1000).nullish() });

const LISTS = `SELECT l.id, l.title, l.description, l.kind, l.visibility, l.created_at, ${userJson("u")} AS user,
  (SELECT COUNT(*) FROM collection_entries e WHERE e.collection_id = l.id) AS entry_count,
  (SELECT COUNT(*) FROM collection_entries e WHERE e.collection_id = l.id AND e.status = 'done') AS done_count
  FROM collections l JOIN users u ON u.id = l.user_id`;
const ENTRIES = `SELECT ${itemJson("i", "c")} AS item, e.note, e.status, e.position, e.added_at
  FROM collection_entries e JOIN items i ON i.id = e.item_id JOIN categories c ON c.id = i.category_id WHERE e.collection_id = ?`;

const toList = <T extends { user: string }>(row: T) => ({ ...row, user: JSON.parse(row.user) });
const toEntry = <T extends { item: string }>(row: T) => ({ ...row, item: JSON.parse(row.item) });

/** `viewerId` decides: a private list answers other people exactly like one that does not exist. */
async function detail(env: Bindings, id: string, viewerId: string) {
  const [lists, entries] = await env.DB.batch([
    env.DB.prepare(`${LISTS} WHERE l.id = ? AND (l.visibility = 'public' OR l.user_id = ?)`).bind(id, viewerId),
    env.DB.prepare(`${ENTRIES} ORDER BY e.position`).bind(id),
  ]);
  const [list] = lists.results as { user: string }[];
  if (!list) fail(404, "Collection not found");
  return { ...toList(list), entries: (entries.results as { item: string }[]).map(toEntry) };
}

async function requireOwned(env: Bindings, id: string, userId: string) {
  const owned = await env.DB.prepare("SELECT 1 FROM collections WHERE id = ? AND user_id = ?").bind(id, userId).first();
  if (!owned) fail(404, "Collection not found");
}

collections.post("/collections", requireUser, async (c) => {
  const data = await readBody(c, collectionIn);
  const id = newId();
  await c.env.DB.prepare("INSERT INTO collections (id, user_id, title, description, kind, visibility, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)")
    .bind(id, c.var.user.id, data.title, data.description, data.kind, data.visibility, nowIso()).run();
  return c.json(await detail(c.env, id, c.var.user.id), 201);
});

collections.get("/me/collections", requireUser, async (c) => {
  const { results } = await c.env.DB.prepare(`${LISTS} WHERE l.user_id = ? ORDER BY l.created_at DESC`).bind(c.var.user.id).all<{ user: string }>();
  return c.json(results.map(toList));
});

collections.delete("/collections/:id", requireUser, async (c) => {
  const { meta } = await c.env.DB.prepare("DELETE FROM collections WHERE id = ? AND user_id = ?").bind(c.req.param("id"), c.var.user.id).run();
  if (!meta.changes) fail(404, "Collection not found");
  return c.body(null, 204);
});

collections.post("/collections/:id/items", requireUser, async (c) => {
  const data = await readBody(c, entryIn);
  const id = c.req.param("id");
  await requireOwned(c.env, id, c.var.user.id);
  if (!(await c.env.DB.prepare("SELECT 1 FROM items WHERE id = ?").bind(data.item_id).first())) fail(404, "Item not found");
  const { meta } = await c.env.DB.prepare(`INSERT INTO collection_entries (collection_id, item_id, note, added_at, position)
    SELECT ?1, ?2, ?3, ?4, COALESCE(MAX(position), -1) + 1 FROM collection_entries WHERE collection_id = ?1 ON CONFLICT DO NOTHING`)
    .bind(id, data.item_id, data.note, nowIso()).run();
  if (!meta.changes) fail(409, "Item already in this list");
  return c.json(await detail(c.env, id, c.var.user.id), 201);
});

collections.patch("/collections/:id/items/:itemId", requireUser, async (c) => {
  const data = await readBody(c, entryPatch);
  const { id, itemId } = c.req.param();
  await requireOwned(c.env, id, c.var.user.id);
  const { meta } = await c.env.DB.prepare(`UPDATE collection_entries SET status = COALESCE(?, status), note = COALESCE(?, note)
    WHERE collection_id = ? AND item_id = ?`).bind(data.status ?? null, data.note ?? null, id, itemId).run();
  if (!meta.changes) fail(404, "Item not in this list");
  const entry = await c.env.DB.prepare(`${ENTRIES} AND e.item_id = ?`).bind(id, itemId).first<{ item: string }>();
  return c.json(toEntry(entry ?? fail(404, "Item not in this list")));
});

collections.delete("/collections/:id/items/:itemId", requireUser, async (c) => {
  const { id, itemId } = c.req.param();
  await requireOwned(c.env, id, c.var.user.id);
  const { meta } = await c.env.DB.prepare("DELETE FROM collection_entries WHERE collection_id = ? AND item_id = ?").bind(id, itemId).run();
  if (!meta.changes) fail(404, "Item not in this list");
  return c.body(null, 204);
});

const readers = new Hono<OptionalApp>();

readers.get("/users/:username/collections", optionalUser, async (c) => {
  const owner = await findUser(c.env, c.req.param("username"));
  const { results } = await c.env.DB.prepare(`${LISTS} WHERE l.user_id = ? AND (l.visibility = 'public' OR l.user_id = ?) ORDER BY l.created_at DESC`)
    .bind(owner.id, c.var.viewer?.id ?? "").all<{ user: string }>();
  return c.json(results.map(toList));
});

readers.get("/collections/:id", optionalUser, async (c) => c.json(await detail(c.env, c.req.param("id"), c.var.viewer?.id ?? "")));

collections.route("/", readers as unknown as Hono<App>);

export default collections;
