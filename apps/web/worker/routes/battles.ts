import { Hono } from "hono";
import { z } from "zod";
import type { App, Bindings, OptionalApp } from "../env";
import { optionalUser, requireUser } from "../lib/auth";
import { addXp } from "../lib/db";
import { fail, newId, nowIso, readBody } from "../lib/http";
import { itemJson } from "../lib/shapes";

const battles = new Hono<App>();

const battleIn = z.object({ item_a_id: z.string().max(64), item_b_id: z.string().max(64) });
const voteIn = z.object({ choice: z.enum(["a", "b"]) });

// ?1 is the reader's id, or an empty string.
const BATTLES = `SELECT b.id, ${itemJson("ia", "ca")} AS item_a, ${itemJson("ib", "cb")} AS item_b,
  (SELECT COUNT(*) FROM battle_votes WHERE battle_id = b.id AND choice = 'a') AS votes_a,
  (SELECT COUNT(*) FROM battle_votes WHERE battle_id = b.id AND choice = 'b') AS votes_b,
  (SELECT choice FROM battle_votes WHERE battle_id = b.id AND user_id = ?1) AS my_choice, b.created_at
  FROM battles b JOIN items ia ON ia.id = b.item_a_id JOIN categories ca ON ca.id = ia.category_id
  JOIN items ib ON ib.id = b.item_b_id JOIN categories cb ON cb.id = ib.category_id`;

type Battle = { item_a: string; item_b: string; votes_a: number; votes_b: number };

const toBattle = (row: Battle) => ({ ...row, item_a: JSON.parse(row.item_a), item_b: JSON.parse(row.item_b) });

async function getBattle(env: Bindings, id: string, viewerId: string) {
  const row = await env.DB.prepare(`${BATTLES} WHERE b.id = ?2`).bind(viewerId, id).first<Battle>();
  return toBattle(row ?? fail(404, "Battle not found"));
}

battles.get("/battles", optionalUser as never, async (c) => {
  const viewer = (c as unknown as { var: OptionalApp["Variables"] }).var.viewer;
  const { results } = await c.env.DB.prepare(`${BATTLES} ORDER BY b.created_at DESC, b.rowid LIMIT 30`).bind(viewer?.id ?? "").all<Battle>();
  return c.json(results.map(toBattle).sort((x, y) => y.votes_a + y.votes_b - x.votes_a - x.votes_b));
});

battles.post("/battles", requireUser, async (c) => {
  const { item_a_id: a, item_b_id: b } = await readBody(c, battleIn);
  if (a === b) fail(422, "Pick two different items");
  const found = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM items WHERE id IN (?, ?)").bind(a, b).first<number>("n");
  if (found !== 2) fail(404, "Item not found");
  const id = newId();
  const { meta } = await c.env.DB.prepare("INSERT INTO battles (id, item_a_id, item_b_id, created_by, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING")
    .bind(id, a, b, c.var.user.id, nowIso()).run();
  if (!meta.changes) fail(409, "This battle already exists");
  return c.json(await getBattle(c.env, id, c.var.user.id), 201);
});

battles.post("/battles/:id/vote", requireUser, async (c) => {
  const { choice } = await readBody(c, voteIn);
  const db = c.env.DB;
  const id = c.req.param("id");
  const user = c.var.user;
  if (!(await db.prepare("SELECT 1 FROM battles WHERE id = ?").bind(id).first())) fail(404, "Battle not found");
  const first = await db.prepare("INSERT INTO battle_votes (battle_id, user_id, choice, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING")
    .bind(id, user.id, choice, nowIso()).run();
  if (first.meta.changes) await addXp(db, user.id, 5).run();
  // Choosing the same side again withdraws the vote.
  else await db.prepare("UPDATE battle_votes SET choice = iif(choice IS ?1, NULL, ?1) WHERE battle_id = ?2 AND user_id = ?3").bind(choice, id, user.id).run();
  return c.json(await getBattle(c.env, id, user.id));
});

export default battles;
