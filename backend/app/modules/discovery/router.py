"""Taste profile, recommendations, review digests, map data.

Deterministic v1 of the AI layer: everything is computed from the user's own
review graph. The LLM hook (summaries in prose, embeddings) plugs in behind
these same endpoints later without changing the frontend.
"""

from collections import Counter

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import get_current_user
from app.modules.catalog.models import Category, Item
from app.modules.catalog.router import ItemOut
from app.modules.identity.models import User
from app.modules.reviews.models import Review
from app.modules.social.models import Follow

router = APIRouter(tags=["discovery"])


# ---------- Taste profile ----------

class CategoryTaste(BaseModel):
    slug: str
    name: str
    icon: str | None
    count: int
    avg_rating: float


class TasteProfile(BaseModel):
    categories: list[CategoryTaste]
    top_moods: list[str]
    generosity: float  # your avg minus 3.5 neutral midpoint
    total_reviews: int
    spend: dict[str, float]  # currency -> total


@router.get("/me/taste", response_model=TasteProfile)
def taste(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.execute(
        select(Review, Category)
        .join(Item, Review.item_id == Item.id)
        .join(Category, Item.category_id == Category.id)
        .where(Review.user_id == user.id, Review.status == "published")
    ).all()
    by_cat: dict[str, list] = {}
    moods: Counter[str] = Counter()
    spend: Counter[str] = Counter()
    ratings = []
    for review, cat in rows:
        by_cat.setdefault(cat.slug, [cat, []])[1].append(review.rating)
        ratings.append(review.rating)
        if review.mood:
            moods[review.mood.lower()] += 1
        if review.price_paid and review.currency:
            spend[review.currency] += float(review.price_paid)
    categories = sorted(
        (
            CategoryTaste(
                slug=slug, name=cat.name, icon=cat.icon,
                count=len(rs), avg_rating=round(sum(rs) / len(rs), 2),
            )
            for slug, (cat, rs) in by_cat.items()
        ),
        key=lambda c: c.count,
        reverse=True,
    )
    return TasteProfile(
        categories=categories,
        top_moods=[m for m, _ in moods.most_common(4)],
        generosity=round((sum(ratings) / len(ratings) - 3.5) if ratings else 0.0, 2),
        total_reviews=len(ratings),
        spend={k: round(v, 2) for k, v in spend.items()},
    )


@router.get("/users/{username}/taste", response_model=TasteProfile)
def public_taste(username: str, db: Session = Depends(get_db)):
    """Public taste snapshot — computed from public reviews only."""
    from fastapi import HTTPException

    target = db.scalar(select(User).where(User.username == username.lower()))
    if target is None:
        raise HTTPException(404, "User not found")
    rows = db.execute(
        select(Review, Category)
        .join(Item, Review.item_id == Item.id)
        .join(Category, Item.category_id == Category.id)
        .where(
            Review.user_id == target.id,
            Review.status == "published",
            Review.visibility == "public",
        )
    ).all()
    by_cat: dict[str, list] = {}
    moods: Counter[str] = Counter()
    ratings = []
    for review, cat in rows:
        by_cat.setdefault(cat.slug, [cat, []])[1].append(review.rating)
        ratings.append(review.rating)
        if review.mood:
            moods[review.mood.lower()] += 1
    categories = sorted(
        (
            CategoryTaste(
                slug=slug, name=cat.name, icon=cat.icon,
                count=len(rs), avg_rating=round(sum(rs) / len(rs), 2),
            )
            for slug, (cat, rs) in by_cat.items()
        ),
        key=lambda c: c.count,
        reverse=True,
    )
    return TasteProfile(
        categories=categories,
        top_moods=[m for m, _ in moods.most_common(4)],
        generosity=round((sum(ratings) / len(ratings) - 3.5) if ratings else 0.0, 2),
        total_reviews=len(ratings),
        spend={},  # money is private — never exposed publicly
    )


# ---------- Recommendations ----------

class Recommendation(BaseModel):
    item: ItemOut
    reason: str
    score: float


@router.get("/me/recommendations", response_model=list[Recommendation])
def recommendations(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    reviewed = set(
        db.scalars(select(Review.item_id).where(Review.user_id == user.id)).all()
    )
    # category affinity from the user's own ratings
    my_rows = db.execute(
        select(Item.category_id, Review.rating)
        .join(Review, Review.item_id == Item.id)
        .where(Review.user_id == user.id)
    ).all()
    aff: dict[int, list[int]] = {}
    for cat_id, rating in my_rows:
        aff.setdefault(cat_id, []).append(rating)
    aff_score = {cat: sum(rs) / len(rs) for cat, rs in aff.items()}

    # what people the user follows loved
    followees = select(Follow.followee_id).where(Follow.follower_id == user.id)
    friend_rows = db.execute(
        select(Review.item_id, User.display_name, Review.rating)
        .join(User, Review.user_id == User.id)
        .where(Review.user_id.in_(followees), Review.rating >= 4, Review.visibility == "public")
    ).all()
    friend_loves = {item_id: (name, rating) for item_id, name, rating in friend_rows}

    cat_names = {c.id: c.name for c in db.scalars(select(Category)).all()}
    recs: list[Recommendation] = []
    for item in db.scalars(select(Item).where(Item.status == "active")).unique().all():
        if item.id in reviewed:
            continue
        base = item.stats.weighted_rating if item.stats and item.stats.weighted_rating else 3.3
        score = base
        reason = "Highly rated worldwide"
        if item.category_id in aff_score and aff_score[item.category_id] >= 4:
            score += 0.5
            reason = f"Because you rate {cat_names.get(item.category_id, 'this category').lower()} highly"
        if item.id in friend_loves:
            name, rating = friend_loves[item.id]
            score += 0.8
            reason = f"{name} rated it {rating}★"
        recs.append(Recommendation(item=ItemOut.model_validate(item), reason=reason, score=round(score, 2)))
    recs.sort(key=lambda r: r.score, reverse=True)
    return recs[:12]


# ---------- Item digest ("what people say") ----------

class Digest(BaseModel):
    top_pros: list[tuple[str, int]]
    top_cons: list[tuple[str, int]]
    recommend_pct: int | None
    quote: str | None
    quote_author: str | None


@router.get("/items/{item_id}/digest", response_model=Digest)
def digest(item_id: str, db: Session = Depends(get_db)):
    reviews = db.scalars(
        select(Review).where(
            Review.item_id == item_id, Review.status == "published", Review.visibility == "public"
        )
    ).unique().all()
    pros: Counter[str] = Counter()
    cons: Counter[str] = Counter()
    recs = []
    best = None
    for r in reviews:
        for p in r.pros:
            pros[p.strip().capitalize()] += 1
        for c in r.cons:
            cons[c.strip().capitalize()] += 1
        if r.would_recommend is not None:
            recs.append(r.would_recommend)
        if r.body and (best is None or r.helpful_count > best.helpful_count):
            best = r
    return Digest(
        top_pros=pros.most_common(4),
        top_cons=cons.most_common(4),
        recommend_pct=round(100 * sum(recs) / len(recs)) if recs else None,
        quote=best.body[:200] if best else None,
        quote_author=best.user.display_name if best else None,
    )


# ---------- Map ----------

class MapPin(BaseModel):
    item: ItemOut
    rating: int
    experienced_on: str | None


class MapData(BaseModel):
    pins: list[MapPin]
    countries: int
    cities: int
    places: int


@router.get("/me/map", response_model=MapData)
def my_map(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.execute(
        select(Review, Item)
        .join(Item, Review.item_id == Item.id)
        .where(Review.user_id == user.id, Review.status == "published", Item.lat.is_not(None))
    ).all()
    pins = [
        MapPin(
            item=ItemOut.model_validate(item),
            rating=review.rating,
            experienced_on=review.experienced_on.isoformat() if review.experienced_on else None,
        )
        for review, item in rows
    ]
    return MapData(
        pins=pins,
        countries=len({p.item.country_code for p in pins if p.item.country_code}),
        cities=len({p.item.city for p in pins if p.item.city}),
        places=len(pins),
    )
