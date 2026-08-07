# LifeReview

Universal review platform — one passport for everything you experience: movies, anime, books, games, restaurants, travel, products, and more.

**Live:** https://lifereview.vercel.app (frontend, Vercel) · https://api-production-1b628.up.railway.app (API, Railway — docs at `/docs`)

Full design dossier (architecture, schema, roadmap): see the published design doc, or `docs/` as it grows.

## Stack

- **Frontend** — Next.js 16 · React 19 · TypeScript · Tailwind v4 · Motion (framer-motion) · Radix UI (`apps/web`)
- **Backend** — FastAPI · SQLAlchemy 2 · Pydantic v2 (`backend`)
- **Database** — SQLite for zero-setup dev, PostgreSQL 16 for production (`docker-compose.yml`)

## Quick start

```bash
# 1. Backend (http://localhost:8000, docs at /docs)
cd backend
uv sync
uv run python seed.py          # categories, items, demo users, reviews
uv run uvicorn app.main:app --reload

# 2. Frontend (http://localhost:3000)
cd apps/web
npm install
npm run dev
```

Demo login: `demo@lifereview.app` / `password123`

### Sign in with Google (optional)

Create an OAuth **Web application** client in [Google Cloud Console](https://console.cloud.google.com/apis/credentials) with `http://localhost:3000` as an authorized JavaScript origin, then:

```bash
echo 'GOOGLE_CLIENT_ID=xxx.apps.googleusercontent.com' >> backend/.env
```

The login page picks it up automatically (via `GET /v1/auth/config`) and shows the "Continue with Google" button. New Google users get an auto-generated username, verified badge, and their Google avatar.

> Port 3000 busy? `PORT=3001 npm run dev` — the API's CORS allows both 3000 and 3001.

### Using Postgres instead of SQLite

```bash
docker compose up -d postgres redis   # host ports 5442 / 6390 (avoids clashes with other stacks)
echo 'DATABASE_URL=postgresql+psycopg://lifereview:lifereview@localhost:5442/lifereview' > backend/.env
cd backend && uv run python seed.py && uv run python seed_social.py
```

### Full stack in Docker

```bash
docker compose --profile app up --build   # postgres + redis + api (8000) + web (3000)
```

### AI Copilot (optional)

```bash
echo 'ANTHROPIC_API_KEY=sk-ant-...' >> backend/.env
```

Enables `POST /v1/copilot/query` and the "Ask Copilot" box on `/search` — natural-language questions over the catalog and your own passport ("миний 2025 онд үзсэн кинонууд", "best ramen in Tokyo"), answered by Claude Opus 5 with tool access to search/passport/rankings, scoped to the requesting user. Server-side refusal fallbacks are enabled by default (`fallbacks: "default"`).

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
- **Taste Profile & For You** — deterministic v1 of the AI layer: category affinity, moods, generosity, spend; personalized recommendations (friend signals + category affinity) on the feed; per-item "What people say" digest (`app/modules/discovery/`)
- **History imports** — Letterboxd & Goodreads CSV → items auto-created, reviews stamped with original dates (`/import`)
- **Photo uploads** — attach up to 6 photos per review (`POST /v1/media`, served from `/media`), gallery on review cards
- **Communities** — one hub per category: join, discussions, questions, polls with live result bars (`/hub`)
- **Review Battles** — head-to-head item votes with tap-to-vote/retract and animated result bars (`/battles`)
- Real imagery — posters/photos fetched + verified via Wikipedia pageimages (`backend/update_images.py`), poster hero with blurred backdrop on item pages
- Maps — keyless OSM tile-based map card with pin on every place that has coordinates
- Motion system — staggered entrance animations, hover lifts, image zooms, `prefers-reduced-motion` respected
- Seeded demo data across movies, anime, books, games, restaurants, cafes, travel, products

## Layout

```
apps/web/     Next.js app (feed, discover, item, composer, passport, profiles)
backend/      FastAPI modular monolith (identity, catalog, reviews, social)
infra/        docker, nginx (as it grows)
```

## Next milestones (from the roadmap)

Postgres FTS/Elasticsearch (replace LIKE search) → MAL/Steam imports → fake-review detection + trust events ledger → LLM prose summaries + embeddings-based similar items → Alembic migrations (replace create_all) → nginx + CI/CD.
