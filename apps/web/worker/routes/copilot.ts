import Anthropic, { APIConnectionError, APIError } from "@anthropic-ai/sdk";
import { betaZodTool } from "@anthropic-ai/sdk/helpers/beta/zod";
import { Hono } from "hono";
import { z } from "zod";
import type { App } from "../env";
import { requireUser, tooMany } from "../lib/auth";
import { fail, readBody } from "../lib/http";
import { ITEMS, REVIEWS, toItems, toReview, type Item, type ReviewRow } from "../lib/shapes";

const SYSTEM = `You are the LifeReview Copilot. LifeReview is a universal review platform where \
people review everything they experience — films, anime, books, games, restaurants, cafes, \
places, products — and every review becomes part of their personal Life Passport timeline.

Answer the user's question using the tools. Rules:
- Use get_my_passport for questions about the user's own history ("what did I watch in 2025", \
"my top rated anime"). Use search_catalog and get_rankings for questions about the catalog.
- Answer in the same language the user asked in.
- Cite items as markdown links: [Item Name](/i/{category_slug}/{item_slug}) using the \
slug_path field the tools return.
- Be concise: a short direct answer, then a compact list if listing items. No preamble.`;

const CATEGORIES = "movies, anime, books, games, restaurants, cafes, travel, products, music, tv-shows";

const brief = (item: Item) => ({
  name: item.name,
  slug_path: `${item.category.slug}/${item.slug}`,
  category: item.category.name,
  city: item.city,
  rating: item.stats.weighted_rating,
  review_count: item.stats.review_count,
});

const copilot = new Hono<App>();

/** Questions in plain language, answered from the catalog and the asking user's own reviews only. */
copilot.post("/copilot/query", requireUser, async (c) => {
  const { question } = await readBody(c, z.object({ question: z.string().trim().min(1).max(1000) }));
  if (!c.env.ANTHROPIC_API_KEY) fail(501, "Copilot is not configured (set ANTHROPIC_API_KEY)");
  const user = c.var.user;
  if (!(await c.env.AI_LIMIT.limit({ key: user.id })).success) tooMany();

  const db = c.env.DB;
  const cited = new Map<string, Item>();
  const cite = (items: Item[]) => {
    for (const item of items) if (!cited.has(item.id)) cited.set(item.id, item);
  };

  const searchCatalog = betaZodTool({
    name: "search_catalog",
    description: "Search the LifeReview catalog by item name.",
    inputSchema: z.object({
      query: z.string().describe('Text to match against item names, e.g. "ramen" or "interstellar".'),
      category: z.string().default("").describe(`Optional category slug to filter by (${CATEGORIES}).`),
    }),
    run: async ({ query, category }) => {
      const { results } = await db.prepare(`${ITEMS} WHERE i.status = 'active' AND instr(i.search, ?1) AND (?2 = '' OR c.slug = ?2) LIMIT 10`)
        .bind(query.toLowerCase(), category).all<{ item: string }>();
      const items = toItems(results);
      cite(items);
      return JSON.stringify(items.map(brief));
    },
  });

  const getMyPassport = betaZodTool({
    name: "get_my_passport",
    description: "Get the requesting user's own review history (their Life Passport).",
    inputSchema: z.object({
      year: z.number().int().default(0).describe("Optional year filter, e.g. 2025. 0 means all years."),
      category: z.string().default("").describe("Optional category slug filter (movies, anime, travel, ...)."),
    }),
    run: async ({ year, category }) => {
      const { results } = await db.prepare(`${REVIEWS} WHERE r.user_id = ?1 AND r.status = 'published' AND (?2 = '' OR c.slug = ?2)
        AND (?3 = '0' OR substr(COALESCE(r.experienced_on, r.created_at), 1, 4) = ?3) ORDER BY r.created_at DESC LIMIT 100`)
        .bind(user.id, category, String(year)).all<ReviewRow>();
      const reviews = results.map(toReview);
      cite(reviews.map((review) => review.item));
      return JSON.stringify(reviews.map((review) => ({
        item: brief(review.item),
        my_rating: review.rating,
        date: (review.experienced_on ?? review.created_at).slice(0, 10),
        title: review.title,
        mood: review.mood,
      })));
    },
  });

  const getRankings = betaZodTool({
    name: "get_rankings",
    description: "Get the top-rated items in a category, by trust-weighted rating.",
    inputSchema: z.object({
      category: z.string().describe(`Category slug (${CATEGORIES}).`),
      limit: z.number().int().default(5).describe("How many items to return (max 10)."),
    }),
    run: async ({ category, limit }) => {
      const { results } = await db.prepare(`${ITEMS} WHERE i.status = 'active' AND c.slug = ? ORDER BY i.weighted_rating DESC NULLS LAST, i.rowid LIMIT ?`)
        .bind(category, Math.min(Math.max(limit, 1), 10)).all<{ item: string }>();
      const items = toItems(results);
      cite(items);
      return JSON.stringify(items.map(brief));
    },
  });

  const client = new Anthropic({ apiKey: c.env.ANTHROPIC_API_KEY });
  let final;
  try {
    final = await client.beta.messages.toolRunner({
      model: "claude-opus-5",
      max_tokens: 16000,
      system: SYSTEM,
      output_config: { effort: "low" },
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      thread: false, // a message thread can skip the fallbacks
      max_iterations: 10,
      tools: [searchCatalog, getMyPassport, getRankings],
      messages: [{ role: "user", content: question }],
    }).runUntilDone();
  } catch (error) {
    if (error instanceof APIConnectionError) fail(502, "Copilot could not reach the model API");
    if (!(error instanceof APIError)) throw error;
    // The reader gets no details: upstream messages can describe the owner's account.
    console.error("Copilot upstream error", error.status, error.message);
    fail(502, "Copilot upstream error. Try again later");
  }

  if (final.stop_reason === "refusal") return c.json({ answer: "I can't help with that question.", items: [] });
  const answer = final.content.map((block) => (block.type === "text" ? block.text : "")).join("").trim();
  return c.json({ answer: answer || "I couldn't find an answer to that.", items: [...cited.values()].slice(0, 6) });
});

export default copilot;
