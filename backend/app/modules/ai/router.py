"""AI Copilot — natural-language queries over the catalog and the user's passport.

Claude Opus 5 with the SDK tool runner: the model calls internal search/passport/
rankings tools (scoped to the requesting user) and answers with citations back
to catalog items. Enabled when ANTHROPIC_API_KEY is set; 501 otherwise.
"""

import json

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.security import get_current_user
from app.modules.catalog.models import Category, Item
from app.modules.catalog.router import ItemOut
from app.modules.identity.models import User
from app.modules.reviews.models import Review

router = APIRouter(tags=["ai"])

SYSTEM = """You are the LifeReview Copilot. LifeReview is a universal review platform where \
people review everything they experience — films, anime, books, games, restaurants, cafes, \
places, products — and every review becomes part of their personal Life Passport timeline.

Answer the user's question using the tools. Rules:
- Use get_my_passport for questions about the user's own history ("what did I watch in 2025", \
"my top rated anime"). Use search_catalog and get_rankings for questions about the catalog.
- Answer in the same language the user asked in.
- Cite items as markdown links: [Item Name](/i/{category_slug}/{item_slug}) using the \
slug_path field the tools return.
- Be concise: a short direct answer, then a compact list if listing items. No preamble."""


class CopilotIn(BaseModel):
    question: str = Field(min_length=1, max_length=1000)


class CopilotOut(BaseModel):
    answer: str
    items: list[ItemOut]


def _item_brief(item: Item) -> dict:
    stats = item.stats
    return {
        "name": item.name,
        "slug_path": f"{item.category.slug}/{item.slug}",
        "category": item.category.name,
        "city": item.city,
        "rating": stats.weighted_rating if stats else None,
        "review_count": stats.review_count if stats else 0,
    }


@router.post("/copilot/query", response_model=CopilotOut)
def copilot_query(
    data: CopilotIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    if not settings.anthropic_api_key:
        raise HTTPException(501, "Copilot is not configured (set ANTHROPIC_API_KEY)")

    import anthropic
    from anthropic import beta_tool

    cited: dict[str, Item] = {}

    def _cite(items: list[Item]) -> None:
        for item in items:
            cited.setdefault(item.id, item)

    @beta_tool
    def search_catalog(query: str, category: str = "") -> str:
        """Search the LifeReview catalog by item name.

        Args:
            query: Text to match against item names, e.g. "ramen" or "interstellar".
            category: Optional category slug to filter by (movies, anime, books, games,
                restaurants, cafes, travel, products, music, tv-shows).
        """
        stmt = select(Item).where(Item.status == "active", Item.name.ilike(f"%{query}%"))
        if category:
            stmt = stmt.join(Item.category).where(Category.slug == category)
        items = db.scalars(stmt.limit(10)).unique().all()
        _cite(items)
        return json.dumps([_item_brief(i) for i in items])

    @beta_tool
    def get_my_passport(year: int = 0, category: str = "") -> str:
        """Get the requesting user's own review history (their Life Passport).

        Args:
            year: Optional year filter, e.g. 2025. 0 means all years.
            category: Optional category slug filter (movies, anime, travel, ...).
        """
        stmt = (
            select(Review)
            .join(Review.item)
            .where(Review.user_id == user.id, Review.status == "published")
        )
        if category:
            stmt = stmt.join(Item.category).where(Category.slug == category)
        reviews = db.scalars(stmt.order_by(Review.created_at.desc()).limit(100)).unique().all()
        rows = []
        for r in reviews:
            when = (r.experienced_on or r.created_at.date()).isoformat()
            if year and not when.startswith(str(year)):
                continue
            rows.append({
                "item": _item_brief(r.item),
                "my_rating": r.rating,
                "date": when,
                "title": r.title,
                "mood": r.mood,
            })
        _cite([r.item for r in reviews])
        return json.dumps(rows)

    @beta_tool
    def get_rankings(category: str, limit: int = 5) -> str:
        """Get the top-rated items in a category, by trust-weighted rating.

        Args:
            category: Category slug (movies, anime, books, games, restaurants, cafes,
                travel, products, music, tv-shows).
            limit: How many items to return (max 10).
        """
        from app.modules.catalog.models import ItemStats

        items = db.scalars(
            select(Item)
            .join(Item.category)
            .outerjoin(Item.stats)
            .where(Item.status == "active", Category.slug == category)
            .order_by(ItemStats.weighted_rating.desc().nulls_last())
            .limit(min(limit, 10))
        ).unique().all()
        _cite(items)
        return json.dumps([_item_brief(i) for i in items])

    client = anthropic.Anthropic(api_key=settings.anthropic_api_key)
    try:
        runner = client.beta.messages.tool_runner(
            model="claude-opus-5",
            max_tokens=16000,
            system=SYSTEM,
            output_config={"effort": "low"},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
            tools=[search_catalog, get_my_passport, get_rankings],
            messages=[{"role": "user", "content": data.question}],
        )
        final = None
        for message in runner:
            final = message
    except anthropic.APIStatusError as e:
        raise HTTPException(502, f"Copilot upstream error: {e.message}")
    except anthropic.APIConnectionError:
        raise HTTPException(502, "Copilot could not reach the model API")

    if final is None:
        raise HTTPException(502, "Copilot returned no response")
    if final.stop_reason == "refusal":
        return CopilotOut(answer="I can't help with that question.", items=[])

    answer = "".join(b.text for b in final.content if b.type == "text").strip()
    items = [ItemOut.model_validate(i) for i in list(cited.values())[:6]]
    return CopilotOut(answer=answer or "I couldn't find an answer to that.", items=items)
