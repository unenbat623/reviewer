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

    from app.core.ws import hub

    hub.loop = asyncio.get_running_loop()
    # Dev convenience; production uses Alembic migrations instead.
    Base.metadata.create_all(engine)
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
