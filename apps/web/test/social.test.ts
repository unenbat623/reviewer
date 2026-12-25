import { describe, expect, it, vi } from "vitest";
import { testApi, type Account } from "./setup";

const t = testApi();
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const fileForm = (content: BlobPart, fields: Record<string, string> = {}, type = "image/png") => {
  const form = new FormData();
  for (const [name, value] of Object.entries(fields)) form.set(name, value);
  form.set("file", new File([content], "file", { type }));
  return form;
};

it("asks for a sign-in on every personal route", async () => {
  const routes = `GET /me, PATCH /me, GET /me/notifications, POST /me/notifications/read, GET /me/passport, GET /me/collections, GET /me/taste, GET /me/map,
    GET /me/recommendations, POST /items, POST /reviews, PATCH /reviews/x, DELETE /reviews/x, POST /reviews/x/comments, POST /reviews/x/reactions/like,
    POST /users/x/follow, POST /collections, DELETE /collections/x, POST /collections/x/items, PATCH /collections/x/items/y, DELETE /collections/x/items/y,
    POST /communities/movies/join, POST /communities/movies/posts, POST /posts/x/poll-vote, POST /battles, POST /battles/x/vote, POST /media, POST /imports,
    POST /copilot/query`.split(",").map((route) => route.trim().split(" "));
  for (const [method, path] of routes) expect([method, path, (await t.call(method, path)).status]).toEqual([method, path, 401]);
});

describe("following", () => {
  it("toggles, counts, notifies and filters the feed", async () => {
    const [anu, bat] = [await t.register("anu"), await t.register("bat")];
    await t.review(anu, (await t.item("books", "dune")).id);
    await t.review(bat, (await t.item("books", "dune")).id);
    expect((await t.call("POST", "/users/BAT/follow", { token: anu.token })).status).toBe(204);
    expect((await t.call("GET", "/users/bat", { token: anu.token })).body).toMatchObject({ review_count: 1, follower_count: 1, following_count: 0, is_following: true });
    expect((await t.call("GET", "/users/bat")).body.is_following).toBe(false);
    const feed = await t.call("GET", "/feed?scope=following", { token: anu.token });
    expect(feed.body.map((r: { user: { username: string } }) => r.user.username)).toEqual(["bat"]);
    expect((await t.call("GET", "/me/notifications", { token: bat.token })).body.notifications[0]).toMatchObject({ kind: "follow", payload: { username: "anu" } });
    expect((await t.call("POST", "/me/notifications/read", { token: bat.token })).status).toBe(204);
    expect((await t.call("GET", "/me/notifications", { token: bat.token })).body.unread_count).toBe(0);
    expect(t.pushed.at(-1)).toEqual({ userId: bat.id, unread: 0 });
    await t.call("POST", "/users/bat/follow", { token: anu.token });
    expect((await t.call("GET", "/users/bat")).body.follower_count).toBe(0);
    expect((await t.call("POST", "/users/anu/follow", { token: anu.token })).body.detail).toBe("Cannot follow yourself");
    expect((await t.call("POST", "/users/nobody/follow", { token: anu.token })).status).toBe(404);
  });

  it("filters the passport by year and category", async () => {
    const anu = await t.register("anu");
    await t.review(anu, (await t.item("books", "dune")).id, { experienced_on: "2024-05-01", visibility: "private" });
    await t.review(anu, (await t.item("movies", "parasite")).id, { experienced_on: "2025-05-01" });
    const slugs = async (search: string) => (await t.call("GET", `/me/passport${search}`, { token: anu.token })).body.map((r: { item: { slug: string } }) => r.item.slug);
    expect(await slugs("")).toEqual(["parasite", "dune"]);
    expect(await slugs("?year=2024")).toEqual(["dune"]);
    expect(await slugs("?category=movies")).toEqual(["parasite"]);
  });

  it("checks the token before opening a notification socket", async () => {
    expect((await t.call("GET", "/ws")).status).toBe(426);
  });
});

describe("collections", () => {
  it("manages a list and hides private ones from everybody else", async () => {
    const [anu, bat] = [await t.register("anu"), await t.register("bat")];
    const as = (who: Account | null, method: string, path: string, body?: object) => t.call(method, path, { token: who?.token, body });
    const list = (await as(anu, "POST", "/collections", { title: "Үзэх", kind: "bucket_list", visibility: "private" })).body;
    expect(list).toMatchObject({ title: "Үзэх", entry_count: 0, done_count: 0, entries: [], user: { username: "anu" } });
    const [a, b] = [await t.item("movies", "parasite"), await t.item("books", "dune")];
    await as(anu, "POST", `/collections/${list.id}/items`, { item_id: a.id });
    const added = await as(anu, "POST", `/collections/${list.id}/items`, { item_id: b.id, note: "дараа" });
    expect(added.status).toBe(201);
    expect(added.body.entries.map((e: { position: number; note: string | null; status: string }) => [e.position, e.note, e.status])).toEqual([[0, null, "todo"], [1, "дараа", "todo"]]);
    expect((await as(anu, "POST", `/collections/${list.id}/items`, { item_id: a.id })).body.detail).toBe("Item already in this list");
    expect((await as(anu, "PATCH", `/collections/${list.id}/items/${b.id}`, { status: "done" })).body).toMatchObject({ status: "done", note: "дараа", item: { slug: "dune" } });
    expect((await as(anu, "GET", "/me/collections")).body[0]).toMatchObject({ entry_count: 2, done_count: 1 });

    for (const who of [bat, null]) {
      expect((await as(who, "GET", `/collections/${list.id}`)).status).toBe(404);
      expect((await as(who, "GET", "/users/anu/collections")).body).toEqual([]);
    }
    expect((await as(bat, "POST", `/collections/${list.id}/items`, { item_id: b.id })).status).toBe(404);
    expect((await as(bat, "PATCH", `/collections/${list.id}/items/${b.id}`, { status: "todo" })).status).toBe(404);
    expect((await as(bat, "DELETE", `/collections/${list.id}/items/${b.id}`)).status).toBe(404);
    expect((await as(bat, "DELETE", `/collections/${list.id}`)).status).toBe(404);
    expect((await as(anu, "DELETE", `/collections/${list.id}/items/${b.id}`)).status).toBe(204);
    expect((await as(anu, "DELETE", `/collections/${list.id}`)).status).toBe(204);
    expect((await as(anu, "GET", `/collections/${list.id}`)).status).toBe(404);
  });
});

describe("communities and battles", () => {
  it("joins, posts and votes in polls", async () => {
    const [anu, bat] = [await t.register("anu"), await t.register("bat")];
    expect((await t.call("GET", "/communities")).body).toHaveLength(10);
    await t.call("POST", "/communities/movies/join", { token: anu.token });
    expect((await t.call("GET", "/communities", { token: anu.token })).body[0]).toMatchObject({ slug: "movies", member_count: 1, category_slug: "movies", is_member: true });
    const post = (body: object) => t.call("POST", "/communities/movies/posts", { token: anu.token, body });
    expect((await post({ kind: "poll", title: "Аль нь?", poll_options: ["A", " "] })).body.detail).toBe("A poll needs at least 2 options");
    expect((await post({ title: "Hello" })).body).toMatchObject({ kind: "discussion", poll: null });
    const poll = (await post({ kind: "poll", title: "Аль нь?", poll_options: ["A", "B"] })).body;
    expect(poll.poll).toEqual({ options: ["A", "B"], counts: [0, 0], total: 0, my_vote: null });
    const vote = (index: unknown) => t.call("POST", `/posts/${poll.id}/poll-vote`, { token: bat.token, body: { option_index: index } });
    expect((await vote(0)).body.poll).toEqual({ options: ["A", "B"], counts: [1, 0], total: 1, my_vote: 0 });
    expect((await vote(1)).body.poll).toMatchObject({ counts: [0, 1], total: 1, my_vote: 1 });
    for (const bad of [2, -1, "0", 0.5, null]) expect((await vote(bad)).status).toBe(422);
    expect((await t.call("GET", "/me", { token: bat.token })).body.xp).toBe(5);
    expect((await t.call("GET", "/communities/movies/posts")).body[0].poll).toMatchObject({ total: 1, my_vote: null });
    expect((await t.call("GET", "/communities/nope")).status).toBe(404);
  });

  it("votes in battles, with XP only once", async () => {
    const anu = await t.register("anu");
    const battle = (await t.call("GET", "/battles")).body[0];
    expect(battle).toMatchObject({ votes_a: 0, votes_b: 0, my_choice: null, item_a: { slug: "interstellar" } });
    const vote = async (choice: string) => (await t.call("POST", `/battles/${battle.id}/vote`, { token: anu.token, body: { choice } })).body;
    expect(await vote("a")).toMatchObject({ votes_a: 1, votes_b: 0, my_choice: "a" });
    expect(await vote("b")).toMatchObject({ votes_a: 0, votes_b: 1, my_choice: "b" });
    expect(await vote("b")).toMatchObject({ votes_a: 0, votes_b: 0, my_choice: null });
    expect(await vote("a")).toMatchObject({ votes_a: 1, my_choice: "a" });
    expect((await t.call("GET", "/me", { token: anu.token })).body.xp).toBe(5);
    const create = (a: string, b: string) => t.call("POST", "/battles", { token: anu.token, body: { item_a_id: a, item_b_id: b } });
    expect((await create(battle.item_b.id, battle.item_a.id)).body.detail).toBe("This battle already exists");
    expect((await create(battle.item_a.id, battle.item_a.id)).status).toBe(422);
    expect((await create(battle.item_a.id, "nope")).status).toBe(404);
    expect((await create(battle.item_a.id, (await t.item("books", "dune")).id)).status).toBe(201);
  });
});

describe("photos", () => {
  it("stores real images only and serves them back", async () => {
    const anu = await t.register("anu");
    const upload = (content: BlobPart, type?: string) => t.call("POST", "/media", { token: anu.token, form: fileForm(content, {}, type) });
    const { status, body } = await upload(PNG);
    expect(status).toBe(201);
    expect(body.url).toMatch(/^http:\/\/localhost\/media\/[0-9a-f]{32}\.png$/);
    const served = await t.call("GET", new URL(body.url).pathname);
    expect(served.headers.get("content-type")).toBe("image/png");
    expect(served.headers.get("x-content-type-options")).toBe("nosniff");
    expect((await upload("<script>alert(1)</script>")).body.detail).toBe("Only JPEG, PNG, WebP or GIF images are allowed");
    expect((await upload(new Uint8Array(5 * 1024 * 1024 + 1))).status).toBe(413);
    expect((await t.call("GET", `/media/${"0".repeat(32)}.png`)).status).toBe(404);

    const { id } = await t.item("books", "dune");
    expect((await t.review(anu, id, { photos: ["https://tracker.example/x.png"] })).status).toBe(422);
    expect((await t.review(anu, id, { photos: [body.url] })).body.photos).toEqual([body.url]);
    expect((await t.call("PATCH", "/me", { token: anu.token, body: { avatar_url: "https://tracker.example/x.png" } })).status).toBe(422);
    expect((await t.call("PATCH", "/me", { token: anu.token, body: { avatar_url: body.url } })).body.avatar_url).toBe(body.url);
  });

  it("stops at the daily limit", async () => {
    const anu = await t.register("anu");
    await t.env.DB.prepare(`INSERT INTO media (name, user_id, size, created_at)
      SELECT items.slug || categories.id, ?, 1, ? FROM items, categories LIMIT 40`).bind(anu.id, new Date().toISOString()).run();
    expect((await t.call("POST", "/media", { token: anu.token, form: fileForm(PNG) })).status).toBe(429);
  });
});

describe("imports", () => {
  const run = (who: Account, source: string, csv: BlobPart) => t.call("POST", "/imports", { token: who.token, form: fileForm(csv, { source }, "text/csv") });

  it("reads Letterboxd, reusing items and rounding half stars like the original", async () => {
    const anu = await t.register("anu");
    const csv = `\uFEFFDate,Name,Year,Rating,Watched Date\r\n2025-01-05,Interstellar,2014,4.5,2025-01-04\r\n2025-01-06,"Crouching Tiger, Hidden ""Dragon""",2000,5,\r\n2025-01-07,Мандухай,1988,3.5,\r\n2025-01-08,Unrated,2001,,\r\n2025-01-09,Too low,2001,0.5,\r\n`;
    expect((await run(anu, "letterboxd", csv)).body).toEqual({ source: "letterboxd", imported: 3, created_items: 2, skipped: 2 });
    const reviews = (await t.call("GET", "/me/passport", { token: anu.token })).body;
    expect(reviews.map((r: Record<string, never> & { item: { name: string; attributes: object } }) => [r.item.name, r.rating, r.experienced_on, r.item.attributes])).toEqual([
      ["Мандухай", 4, "2025-01-07", { year: 1988 }], ['Crouching Tiger, Hidden "Dragon"', 5, "2025-01-06", { year: 2000 }],
      ["Interstellar", 4, "2025-01-04", { year: 2014, director: "Christopher Nolan" }],
    ]);
    expect(reviews[0].tags).toEqual(["imported", "letterboxd"]);
    expect((await t.item("movies", "interstellar")).stats).toMatchObject({ review_count: 1, avg_rating: 4 });
    expect((await t.call("GET", "/me", { token: anu.token })).body.xp).toBe(30);
    expect((await run(anu, "letterboxd", csv)).body).toMatchObject({ imported: 0, created_items: 0, skipped: 5 });
  });

  it("reads Goodreads and refuses what it cannot read", async () => {
    const anu = await t.register("anu");
    expect((await run(anu, "goodreads", "Title,Author,My Rating,Date Read\nDune,Frank Herbert,5,2024/03/09\nShelf only,X,0,\n")).body).toMatchObject({ imported: 1, created_items: 0, skipped: 1 });
    expect((await t.call("GET", "/me/passport", { token: anu.token })).body[0].experienced_on).toBe("2024-03-09");
    expect((await run(anu, "imdb", "a\n1")).body.detail).toBe("Unknown source — supported: letterboxd, goodreads");
    expect((await run(anu, "goodreads", "Title")).body.detail).toBe("Empty CSV");
    expect((await run(anu, "goodreads", new Uint8Array([0xff, 0xfe, 0x00]))).body.detail).toBe("Could not parse CSV");
  });

  it("handles a large export within D1's limits", async () => {
    const anu = await t.register("anu");
    const rows = Array.from({ length: 5000 }, (_, i) => `Film ${i},${1 + (i % 5)}`).join("\n");
    expect((await run(anu, "letterboxd", `Name,Rating\n${rows}`)).body).toMatchObject({ imported: 5000, created_items: 5000 });
    expect((await t.item("movies", "film-4999")).stats).toMatchObject({ review_count: 1, avg_rating: 5 });
    expect((await t.call("GET", "/me", { token: anu.token })).body).toMatchObject({ xp: 50_000, level: 101 });
  });
});

describe("copilot", () => {
  const message = (stop_reason: string, content: object[]) =>
    Response.json({ id: "msg_1", type: "message", role: "assistant", model: "claude-opus-5", content, stop_reason, stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } });
  const ask = (who: Account, question = "миний номнууд") => t.call("POST", "/copilot/query", { token: who.token, body: { question } });

  it("says so when there is no key", async () => {
    expect(await ask(await t.register("anu"))).toMatchObject({ status: 501, body: { detail: "Copilot is not configured (set ANTHROPIC_API_KEY)" } });
  });

  it("sends the original request, and its tools read only the asker's passport", async () => {
    const [anu, bat] = [await t.register("anu"), await t.register("bat")];
    await t.review(anu, (await t.item("books", "dune")).id, { visibility: "private", title: "Mine" });
    await t.review(bat, (await t.item("movies", "parasite")).id, { visibility: "private", title: "Secret of bat" });
    t.env.ANTHROPIC_API_KEY = "test-key";
    const requests: { url: string; headers: Headers; body: Record<string, never> }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      requests.push({ url: String(url), headers: new Headers(init.headers), body: JSON.parse(String(init.body)) });
      return requests.length === 1
        ? message("tool_use", [{ type: "tool_use", id: "tu_1", name: "get_my_passport", input: {} }])
        : message("end_turn", [{ type: "text", text: "[Dune](/i/books/dune)" }]);
    });
    const { status, body } = await ask(anu);
    vi.unstubAllGlobals();
    expect(status).toBe(200);
    expect(body).toMatchObject({ answer: "[Dune](/i/books/dune)", items: [{ slug: "dune" }] });
    expect(requests).toHaveLength(2);
    expect(requests[0].headers.get("anthropic-beta")).toContain("server-side-fallback-2026-07-01");
    expect(requests[0].body).toMatchObject({ model: "claude-opus-5", max_tokens: 16000, output_config: { effort: "low" }, fallbacks: "default" });
    expect(requests[0].body).not.toHaveProperty("thread");
    const sent = JSON.stringify(requests[1].body);
    expect(sent).toContain("Mine");
    expect(sent).not.toContain("Secret of bat");
  });

  it("handles refusals, upstream errors and the limit", async () => {
    const anu = await t.register("anu");
    t.env.ANTHROPIC_API_KEY = "test-key";
    vi.stubGlobal("fetch", async () => message("refusal", []));
    expect((await ask(anu)).body).toEqual({ answer: "I can't help with that question.", items: [] });
    vi.stubGlobal("fetch", async () => Response.json({ type: "error", error: { type: "authentication_error", message: "account detail" } }, { status: 401 }));
    const failed = await ask(anu);
    vi.unstubAllGlobals();
    expect(failed.status).toBe(502);
    expect(JSON.stringify(failed.body)).not.toContain("account detail");
    t.env.AI_LIMIT = { limit: async () => ({ success: false }) };
    expect((await ask(anu)).status).toBe(429);
    expect((await ask(anu, "")).status).toBe(422);
  });
});
