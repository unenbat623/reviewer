import { describe, expect, it } from "vitest";
import { testApi } from "./setup";

const t = testApi();

describe("catalog", () => {
  it("lists categories and items in the original shape, without any ratings", async () => {
    const categories = (await t.call("GET", "/categories")).body;
    expect(categories).toHaveLength(10);
    expect(categories[0]).toEqual({ id: 1, slug: "movies", name: "Movies", icon: "🎬", parent_id: null });
    expect((await t.call("GET", "/items?limit=100")).body).toHaveLength(17);
    expect(await t.item("movies", "interstellar")).toEqual({
      id: expect.any(String), slug: "interstellar", name: "Interstellar", description: null, image_url: expect.stringContaining("https://"),
      attributes: { year: 2014, director: "Christopher Nolan" }, country_code: null, city: null, lat: null, lng: null, category: categories[0],
      stats: { review_count: 0, avg_rating: null, weighted_rating: null, rating_histogram: [0, 0, 0, 0, 0] },
    });
    expect((await t.call("GET", "/items/movies/nope")).body.detail).toBe("Item not found");
  });

  it("filters, pages and refuses bad parameters", async () => {
    expect((await t.call("GET", "/items?category=anime")).body).toHaveLength(3);
    expect((await t.call("GET", "/items?q=RAMEN")).body.map((i: { slug: string }) => i.slug)).toEqual(["ichiran-ramen-shibuya"]);
    expect((await t.call("GET", "/items?limit=5&offset=15")).body).toHaveLength(2);
    for (const bad of ["limit=101", "limit=-1", "offset=-1", "sort=worst"]) expect((await t.call("GET", `/items?${bad}`)).status).toBe(422);
    expect((await t.call("GET", "/search")).status).toBe(422);
    expect((await t.call("GET", "/search?q=%25")).body.items).toEqual([]); // a percent sign is no wildcard
  });

  it("adds items, keeping names in any script apart", async () => {
    const anu = await t.register("anu");
    const add = (name: string) => t.call("POST", "/items", { token: anu.token, body: { category_slug: "movies", name } });
    const first = await add("Чингис хаан");
    expect(first).toMatchObject({ status: 201, body: { slug: "чингис-хаан", name: "Чингис хаан" } });
    expect((await t.item("movies", "чингис-хаан")).id).toBe(first.body.id);
    expect((await add("Мандухай")).status).toBe(201);
    expect((await add("чингис  ХААН")).body.detail).toBe("Item already exists in this category");
    expect((await add("!!!")).status).toBe(422);
    expect((await t.call("GET", `/search?q=${encodeURIComponent("ЧИНГИС")}`)).body.items).toHaveLength(1);
    expect((await t.call("POST", "/items", { body: { category_slug: "movies", name: "X" } })).status).toBe(401);
  });
});

describe("reviews", () => {
  it("creates a review, earns XP and moves the rating", async () => {
    const [anu, bat] = [await t.register("anu"), await t.register("bat")];
    const { id } = await t.item("movies", "interstellar");
    const made = await t.review(anu, id, { title: "Гайхалтай", body: "Сайн кино", pros: ["Music"], would_recommend: true, experienced_on: "2025-01-02", price_paid: 12.345, currency: "USD" });
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({
      rating: 5, title: "Гайхалтай", pros: ["Music"], cons: [], photos: [], would_recommend: true, experienced_on: "2025-01-02", price_paid: 12.35, currency: "USD",
      visibility: "public", helpful_count: 0, like_count: 0, comment_count: 0, user: { username: "anu", xp: 25, is_verified: false }, item: { slug: "interstellar" },
    });
    await t.review(bat, id, { rating: 2 });
    // (5 x 0.5 + 2 x 0.5 + 10 x 3.6) / (1 + 10)
    expect((await t.item("movies", "interstellar")).stats).toEqual({ review_count: 2, avg_rating: 3.5, weighted_rating: 3.591, rating_histogram: [0, 1, 0, 0, 1] });
    expect((await t.call("GET", `/search?q=${encodeURIComponent("САЙН")}`)).body.reviews).toHaveLength(1);
    expect((await t.review(anu, id)).body.detail).toBe("You already reviewed this item — edit it instead");
    expect((await t.review(anu, "nope")).status).toBe(404);
    expect((await t.review(anu, id, { rating: 6 })).status).toBe(422);
    expect((await t.call("POST", "/reviews", { body: { item_id: id, rating: 5 } })).status).toBe(401);
  });

  it("lets only the author edit, and the author or a moderator delete", async () => {
    const [anu, bat] = [await t.register("anu"), await t.register("bat")];
    const { id } = await t.item("movies", "interstellar");
    const review = (await t.review(anu, id)).body;
    const change = { item_id: id, rating: 1 };
    expect((await t.call("PATCH", `/reviews/${review.id}`, { token: bat.token, body: change })).status).toBe(404);
    expect((await t.call("DELETE", `/reviews/${review.id}`, { token: bat.token })).status).toBe(404);
    expect((await t.call("PATCH", `/reviews/${review.id}`, { token: anu.token, body: change })).body.rating).toBe(1);
    expect((await t.item("movies", "interstellar")).stats.avg_rating).toBe(1);
    await t.env.DB.prepare("UPDATE users SET role = 'moderator' WHERE id = ?").bind(bat.id).run();
    expect((await t.call("DELETE", `/reviews/${review.id}`, { token: bat.token })).status).toBe(204);
    expect((await t.item("movies", "interstellar")).stats).toMatchObject({ review_count: 0, avg_rating: null, weighted_rating: null });
  });

  it("keeps private and friends-only reviews to their author everywhere", async () => {
    const [anu, bat] = [await t.register("anu"), await t.register("bat")];
    for (const [slug, visibility] of [["interstellar", "private"], ["parasite", "friends"]]) {
      const { id } = await t.item("movies", slug);
      const review = (await t.review(anu, id, { visibility, body: "hidden words" })).body;
      expect((await t.item("movies", slug)).stats.review_count).toBe(0);
      for (const path of ["/feed", `/items/${id}/reviews`, "/users/anu/reviews"]) expect((await t.call("GET", path, { token: bat.token })).body).toEqual([]);
      expect((await t.call("GET", "/search?q=hidden")).body.reviews).toEqual([]);
      expect((await t.call("GET", `/items/${id}/digest`)).body.quote).toBeNull();
      expect((await t.call("GET", `/reviews/${review.id}/comments`, { token: bat.token })).status).toBe(404);
      expect((await t.call("POST", `/reviews/${review.id}/comments`, { token: bat.token, body: { body: "x" } })).status).toBe(404);
      expect((await t.call("POST", `/reviews/${review.id}/reactions/like`, { token: bat.token })).status).toBe(404);
      expect((await t.call("GET", `/reviews/${review.id}/comments`, { token: anu.token })).status).toBe(200);
    }
    expect((await t.call("GET", "/users/anu/reviews", { token: anu.token })).body).toHaveLength(2);
    expect((await t.call("GET", "/users/anu/taste")).body.total_reviews).toBe(0);
  });

  it("toggles reactions, rewards helpful authors and notifies them once per click", async () => {
    const [anu, bat] = [await t.register("anu"), await t.register("bat")];
    const review = (await t.review(anu, (await t.item("movies", "interstellar")).id)).body;
    const react = (kind: string, token = bat.token) => t.call("POST", `/reviews/${review.id}/reactions/${kind}`, { token });
    const state = async () => (await t.call("GET", "/feed")).body[0];
    expect((await react("helpful")).status).toBe(204);
    await react("like");
    expect(await state()).toMatchObject({ helpful_count: 1, like_count: 1, user: { trust_score: 50.2 } });
    await react("helpful");
    expect(await state()).toMatchObject({ helpful_count: 0, user: { trust_score: 50 } });
    await react("helpful", anu.token); // no reward and no notification for your own
    expect(await state()).toMatchObject({ helpful_count: 1, user: { trust_score: 50 } });
    expect((await react("love")).status).toBe(422);
    const page = (await t.call("GET", "/me/notifications", { token: anu.token })).body;
    expect(page.unread_count).toBe(2);
    expect(page.notifications.at(-1)).toMatchObject({ kind: "helpful", payload: { review_id: review.id, item_name: "Interstellar" }, actor: { username: "bat" }, read_at: null });
    expect(t.pushed).toEqual([{ userId: anu.id, unread: 1 }, { userId: anu.id, unread: 2 }]);
  });

  it("threads comments within one review", async () => {
    const [anu, bat] = [await t.register("anu"), await t.register("bat")];
    const one = (await t.review(anu, (await t.item("movies", "interstellar")).id)).body;
    const two = (await t.review(anu, (await t.item("movies", "parasite")).id)).body;
    const comment = (id: string, body: object) => t.call("POST", `/reviews/${id}/comments`, { token: bat.token, body });
    const first = await comment(one.id, { body: "Санал нэг байна" });
    expect(first).toMatchObject({ status: 201, body: { body: "Санал нэг байна", parent_id: null, user: { username: "bat" } } });
    expect((await comment(one.id, { body: "reply", parent_id: first.body.id })).status).toBe(201);
    expect((await comment(two.id, { body: "reply", parent_id: first.body.id })).status).toBe(404);
    expect((await comment(one.id, { body: "  " })).status).toBe(422);
    expect((await t.call("GET", `/reviews/${one.id}/comments`)).body).toHaveLength(2);
    expect((await t.call("GET", "/feed")).body.find((r: { id: string }) => r.id === one.id).comment_count).toBe(2);
  });
});

describe("discovery", () => {
  it("summarises taste, keeping spending private", async () => {
    const anu = await t.register("anu");
    await t.review(anu, (await t.item("movies", "interstellar")).id, { mood: "Awe", price_paid: 10, currency: "USD" });
    await t.review(anu, (await t.item("movies", "parasite")).id, { rating: 4, mood: "awe", price_paid: 5.5, currency: "USD" });
    await t.review(anu, (await t.item("books", "dune")).id, { rating: 3 });
    expect((await t.call("GET", "/me/taste", { token: anu.token })).body).toEqual({
      categories: [{ slug: "movies", name: "Movies", icon: "🎬", count: 2, avg_rating: 4.5 }, { slug: "books", name: "Books", icon: "📚", count: 1, avg_rating: 3 }],
      top_moods: ["awe"], generosity: 0.5, total_reviews: 3, spend: { USD: 15.5 },
    });
    expect((await t.call("GET", "/users/anu/taste")).body.spend).toEqual({});
  });

  it("recommends unseen items and explains each honestly", async () => {
    const [anu, bat] = [await t.register("anu"), await t.register("bat")];
    await t.review(anu, (await t.item("movies", "interstellar")).id);
    await t.review(bat, (await t.item("books", "dune")).id);
    await t.call("POST", "/users/bat/follow", { token: anu.token });
    const picks = (await t.call("GET", "/me/recommendations", { token: anu.token })).body;
    expect(picks).toHaveLength(12);
    const reason = (slug: string) => picks.find((p: { item: { slug: string } }) => p.item.slug === slug)?.reason;
    expect(picks[0]).toMatchObject({ item: { slug: "dune" }, reason: "bat rated it 5★", score: 4.47 });
    expect(reason("parasite")).toBe("Because you rate movies highly");
    expect(reason("interstellar")).toBeUndefined();
    expect(reason("elden-ring")).toBe("Be the first to review it");
  });

  it("digests what people say and maps visited places", async () => {
    const [anu, bat] = [await t.register("anu"), await t.register("bat")];
    const place = await t.item("travel", "fushimi-inari-shrine");
    await t.review(anu, place.id, { pros: ["free", "Views"], cons: ["crowds"], would_recommend: true, body: "Go early", experienced_on: "2025-10-14" });
    await t.review(bat, place.id, { pros: ["FREE"], would_recommend: false });
    expect((await t.call("GET", `/items/${place.id}/digest`)).body).toEqual({
      top_pros: [["Free", 2], ["Views", 1]], top_cons: [["Crowds", 1]], recommend_pct: 50, quote: "Go early", quote_author: "anu",
    });
    expect((await t.call("GET", "/me/map", { token: anu.token })).body).toMatchObject({
      pins: [{ item: { slug: "fushimi-inari-shrine" }, rating: 5, experienced_on: "2025-10-14" }], countries: 1, cities: 1, places: 1,
    });
  });
});
