import { Hono } from "hono";
import { z } from "zod";
import type { App, Bindings, OptionalApp } from "../env";
import { optionalUser, requireUser } from "../lib/auth";
import { addXp } from "../lib/db";
import { fail, newId, nowIso, optionalText, readBody } from "../lib/http";
import { userJson } from "../lib/shapes";

const communities = new Hono<App>();

const postIn = z.object({
  kind: z.enum(["discussion", "question", "poll"]).default("discussion"),
  title: z.string().trim().min(1).max(200),
  body: optionalText(10_000),
  poll_options: z.array(z.string().max(200)).max(50).nullish(),
});

// ?1 is the reader's id, or an empty string.
const COMMUNITIES = `SELECT m.id, m.slug, m.name, m.description, (SELECT COUNT(*) FROM community_members WHERE community_id = m.id) AS member_count,
  c.slug AS category_slug, EXISTS (SELECT 1 FROM community_members WHERE community_id = m.id AND user_id = ?1) AS is_member
  FROM communities m LEFT JOIN categories c ON c.id = m.category_id`;
const POSTS = `SELECT p.id, p.kind, p.title, p.body, p.created_at, p.poll_options, ${userJson("u")} AS user,
  (SELECT option_index FROM poll_votes WHERE post_id = p.id AND user_id = ?1) AS my_vote
  FROM posts p JOIN users u ON u.id = p.user_id`;

type Community = { id: string; is_member: number };
type Post = { id: string; kind: string; title: string; body: string | null; created_at: string; poll_options: string | null; user: string; my_vote: number | null };

const toCommunity = (row: Community) => ({ ...row, is_member: Boolean(row.is_member) });

async function communityId(env: Bindings, slug: string) {
  return (await env.DB.prepare("SELECT id FROM communities WHERE slug = ?").bind(slug).first<string>("id")) ?? fail(404, "Community not found");
}

async function toPosts(env: Bindings, posts: Post[]) {
  const polls = posts.filter((post) => post.poll_options).map((post) => post.id);
  const { results } = polls.length
    ? await env.DB.prepare(`SELECT post_id, option_index, COUNT(*) AS n FROM poll_votes WHERE post_id IN (SELECT value FROM json_each(?))
        GROUP BY post_id, option_index`).bind(JSON.stringify(polls)).all<{ post_id: string; option_index: number; n: number }>()
    : { results: [] };
  return posts.map(({ poll_options, my_vote, user, ...post }) => {
    const options = poll_options ? (JSON.parse(poll_options) as string[]) : null;
    const counts = options?.map((_, index) => results.find((row) => row.post_id === post.id && row.option_index === index)?.n ?? 0);
    const poll = options && counts ? { options, counts, total: counts.reduce((sum, n) => sum + n, 0), my_vote } : null;
    return { ...post, user: JSON.parse(user), poll };
  });
}

async function getPost(env: Bindings, id: string, viewerId: string) {
  const row = await env.DB.prepare(`${POSTS} WHERE p.id = ?2`).bind(viewerId, id).first<Post>();
  return (await toPosts(env, [row ?? fail(404, "Post not found")]))[0];
}

communities.post("/communities/:slug/join", requireUser, async (c) => {
  const id = await communityId(c.env, c.req.param("slug"));
  const removed = await c.env.DB.prepare("DELETE FROM community_members WHERE community_id = ? AND user_id = ?").bind(id, c.var.user.id).run();
  if (!removed.meta.changes) {
    await c.env.DB.prepare("INSERT INTO community_members (community_id, user_id, joined_at) VALUES (?, ?, ?) ON CONFLICT DO NOTHING")
      .bind(id, c.var.user.id, nowIso()).run();
  }
  return c.body(null, 204);
});

communities.post("/communities/:slug/posts", requireUser, async (c) => {
  const community = await communityId(c.env, c.req.param("slug"));
  const data = await readBody(c, postIn);
  let options: string | null = null;
  if (data.kind === "poll") {
    const given = (data.poll_options ?? []).map((option) => option.trim()).filter(Boolean);
    if (given.length < 2) fail(422, "A poll needs at least 2 options");
    options = JSON.stringify(given.slice(0, 6));
  }
  const id = newId();
  await c.env.DB.batch([
    c.env.DB.prepare("INSERT INTO posts (id, community_id, user_id, kind, title, body, poll_options, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
      .bind(id, community, c.var.user.id, data.kind, data.title, data.body, options, nowIso()),
    addXp(c.env.DB, c.var.user.id, 10),
  ]);
  return c.json(await getPost(c.env, id, c.var.user.id), 201);
});

communities.post("/posts/:id/poll-vote", requireUser, async (c) => {
  const id = c.req.param("id");
  const { option_index: index } = await readBody(c, z.object({ option_index: z.unknown() }));
  const post = await c.env.DB.prepare("SELECT poll_options FROM posts WHERE id = ?").bind(id).first<{ poll_options: string | null }>();
  if (!post?.poll_options) fail(404, "Poll not found");
  const count = (JSON.parse(post.poll_options) as string[]).length;
  if (typeof index !== "number" || !Number.isInteger(index) || index < 0 || index >= count) fail(422, "Invalid option_index");
  const first = await c.env.DB.prepare("INSERT INTO poll_votes (post_id, user_id, option_index, created_at) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING")
    .bind(id, c.var.user.id, index, nowIso()).run();
  if (first.meta.changes) await addXp(c.env.DB, c.var.user.id, 5).run();
  else await c.env.DB.prepare("UPDATE poll_votes SET option_index = ? WHERE post_id = ? AND user_id = ?").bind(index, id, c.var.user.id).run();
  return c.json(await getPost(c.env, id, c.var.user.id));
});

const readers = new Hono<OptionalApp>();

readers.get("/communities", optionalUser, async (c) => {
  const { results } = await c.env.DB.prepare(`${COMMUNITIES} ORDER BY member_count DESC, m.category_id`).bind(c.var.viewer?.id ?? "").all<Community>();
  return c.json(results.map(toCommunity));
});

readers.get("/communities/:slug", optionalUser, async (c) => {
  const row = await c.env.DB.prepare(`${COMMUNITIES} WHERE m.slug = ?2`).bind(c.var.viewer?.id ?? "", c.req.param("slug")).first<Community>();
  return c.json(toCommunity(row ?? fail(404, "Community not found")));
});

readers.get("/communities/:slug/posts", optionalUser, async (c) => {
  const community = await communityId(c.env, c.req.param("slug"));
  const { results } = await c.env.DB.prepare(`${POSTS} WHERE p.community_id = ?2 ORDER BY p.created_at DESC LIMIT 50`)
    .bind(c.var.viewer?.id ?? "", community).all<Post>();
  return c.json(await toPosts(c.env, results));
});

communities.route("/", readers as unknown as Hono<App>);

export default communities;
