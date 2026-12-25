# LifeReview

Universal review platform — one passport for everything you experience: movies, anime, books, games, restaurants, travel, products, and more.

The whole app is one Cloudflare Worker, `lifereview`: Next.js pages and the API on the same address.

## Stack

- **Pages** — Next.js 16 on [vinext](https://github.com/cloudflare/vinext) · React 19 · TypeScript · Tailwind v4 · Motion · Radix UI
- **API** — Hono and Zod, under `/v1` (`apps/web/worker`)
- **Storage** — D1 (database), R2 (photos), one Durable Object per user (live notifications)

## Run it locally

Needs Node 22 or newer. Nothing here touches a Cloudflare account.

```bash
cd apps/web
npm install
cp .env.example .dev.vars          # then set SECRET_KEY: openssl rand -hex 32
npm run db:migrate:local           # tables, categories, items, communities, battles
npm run dev
```

`npm test` runs the API tests against a temporary local database.

The site starts without users or reviews. To look around with sample content on your own computer, run
`npm run db:sample:local`, and `npm run db:sample:remove:local` to take it away. The sample accounts are labelled
"(sample)" and have no password. Do not load them on the public site.

## Deploy

```bash
cd apps/web
npx wrangler d1 create lifereview                # put the printed id in wrangler.jsonc
npx wrangler r2 bucket create lifereview-media
npm run db:migrate
npm run deploy
npx wrangler secret put SECRET_KEY               # required, 32 characters or more
```

| Secret | Needed for | Without it |
|---|---|---|
| `SECRET_KEY` | signing in | nobody can register or sign in (503) |
| `GOOGLE_CLIENT_ID` | "Continue with Google" | the button is hidden |
| `ANTHROPIC_API_KEY` | the Copilot on `/search`, billed per question | the box is hidden |

For Google, create an OAuth client of type **Web application** in the
[Google Cloud Console](https://console.cloud.google.com/apis/credentials) and add the site's address as an authorized JavaScript origin.

To make somebody a moderator, who can delete any review through the API:

```bash
npx wrangler d1 execute DB --remote --command "UPDATE users SET role = 'moderator' WHERE username = 'NAME'"
```

Uploads stop at 40 photos a day per account and 9 GB in total, below the 10 GB that R2 stores for free.

## What works today

- Email/password auth (JWT) + **Sign in with Google** (ID-token verification against Google JWKS)
- **Profile 2.0** — banner hero, avatar upload, edit-profile dialog (Radix), Overview/Reviews/Lists tabs with animated indicator (Motion), public taste snapshot
- **App shell** — desktop: fixed sidebar (search, iconed nav with sliding active pill, compose button, user card); mobile: slim top bar + bottom tab bar with raised compose button
- **Design system "Stamp" v2** — Fraunces display + Schibsted Grotesk UI type (self-hosted via next/font), paper-grain texture, layered surfaces, landing hero with animated poster fan, editorial Discover (featured #1 card + horizontal shelves), page transitions, skeleton loading, spring star-rating input
- Catalog: 10 categories, per-category JSON attributes, item search/filter/sort
- Reviews: rating, title, body, pros/cons, mood, date, price, visibility (public/friends/private)
- **Trust-weighted Bayesian ratings** — small samples shrink toward the prior; author trust weights each vote (dossier §14)
- Reactions (like/helpful — helpful feeds author trust score), comment threads on every review card
- Unified search — navbar search over items and review text (`/search`)
- Social: follows, profile pages, global + following feed
- **Life Passport** — personal timeline grouped by year, XP/levels
- **Collections & bucket lists** — create lists, save items from any item page, todo/done progress, public/private
- **Notifications** — follow/like/helpful/comment events, **live WebSocket pushes** (`/v1/ws`) with slow-poll fallback, mark-as-read syncs across tabs
- **AI Copilot** — env-gated natural-language search over catalog + passport (Claude Opus 5 tool runner)
- **Travel Map** — world map built from OSM tiles with pins for every reviewed place + places/cities/countries stats (`/map`)
- **Taste Profile & For You** — deterministic v1 of the AI layer: category affinity, moods, generosity, spend; personalized recommendations (friend signals + category affinity) on the feed; per-item "What people say" digest (`worker/routes/discovery.ts`)
- **History imports** — Letterboxd & Goodreads CSV → items auto-created, reviews stamped with original dates (`/import`)
- **Photo uploads** — attach up to 6 photos per review (`POST /v1/media`, served from `/media`), gallery on review cards
- **Communities** — one hub per category: join, discussions, questions, polls with live result bars (`/hub`)
- **Review Battles** — head-to-head item votes with tap-to-vote/retract and animated result bars (`/battles`)
- Real imagery — posters/photos hosted by Wikipedia (addresses in `migrations/0002_catalog.sql`), poster hero with blurred backdrop on item pages
- Maps — keyless OSM tile-based map card with pin on every place that has coordinates
- Motion system — staggered entrance animations, hover lifts, image zooms, `prefers-reduced-motion` respected
- Starting catalog across movies, anime, books, games, restaurants, cafes, travel, products

## Layout

```
apps/web/app, components, lib   pages
apps/web/worker                 API: routes/, lib/, hub.ts (live notifications)
apps/web/migrations             D1 schema and starting catalog
apps/web/seed                   optional sample content
apps/web/test                   API tests
```
