from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.core.config import settings
from app.core.db import Base, engine
from app.modules.ai.router import router as ai_router
from app.modules.battles.router import router as battles_router
from app.modules.catalog.router import router as catalog_router
from app.modules.collections.router import router as collections_router
from app.modules.communities.router import router as communities_router
from app.modules.discovery.router import router as discovery_router
from app.modules.identity.router import router as identity_router
from app.modules.imports.router import router as imports_router
from app.modules.media.router import UPLOAD_DIR, router as media_router
from app.modules.reviews.router import router as reviews_router
from app.modules.social.router import router as social_router


@asynccontextmanager
async def lifespan(app: FastAPI):
    import asyncio
    import os
    import threading

    from app.core.ws import hub

    hub.loop = asyncio.get_running_loop()

    # One-shot destructive reset, guarded by an exact token; used to clear an old
    # unrelated schema when taking over a database. Unset the var after it runs.
    if os.environ.get("WIPE_DB") == "lifeos-2026-08-07" and engine.dialect.name == "postgresql":
        from sqlalchemy import text

        with engine.begin() as conn:
            conn.execute(text("DROP SCHEMA public CASCADE"))
            conn.execute(text("CREATE SCHEMA public"))
        print("WIPE_DB: dropped and recreated public schema")

    # Dev convenience; production uses Alembic migrations instead.
    Base.metadata.create_all(engine)

    # SEED_DEMO=1: populate an empty database with demo data on first boot
    # (categories, items, users, reviews, communities, battles + poster images).
    if os.environ.get("SEED_DEMO") == "1":
        from app.core.db import SessionLocal
        from app.modules.catalog.models import Category, Item

        with SessionLocal() as db:
            empty = db.query(Category).count() == 0
            missing_images = db.query(Item).filter(Item.image_url.is_(None)).count() > 0

        if empty or missing_images:
            def _seed(run_full: bool) -> None:
                try:
                    import seed
                    import seed_social
                    import update_images

                    if run_full:
                        seed.main()
                        seed_social.main()
                    update_images.main()  # idempotent; retries items still missing art
                except Exception as exc:  # demo data must never take the API down
                    print(f"demo seed failed: {exc}")

            threading.Thread(target=_seed, args=(empty,), daemon=True).start()
    yield


app = FastAPI(title=settings.app_name, version="0.1.0", lifespan=lifespan)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# reviews/discovery before catalog: their literal-tail routes (/items/{id}/reviews,
# /items/{id}/digest) must register ahead of the catch-all /items/{cat}/{slug}
for r in (
    identity_router,
    reviews_router,
    discovery_router,
    catalog_router,
    social_router,
    collections_router,
    communities_router,
    battles_router,
    media_router,
    imports_router,
    ai_router,
):
    app.include_router(r, prefix="/v1")

app.mount("/media", StaticFiles(directory=UPLOAD_DIR), name="media")


@app.get("/healthz")
def healthz():
    return {"status": "ok"}
