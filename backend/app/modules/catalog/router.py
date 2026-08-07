import re

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import get_current_user
from app.modules.catalog.models import Category, Item, ItemStats
from app.modules.identity.models import User

router = APIRouter(tags=["catalog"])


class CategoryOut(BaseModel):
    id: int
    slug: str
    name: str
    icon: str | None
    parent_id: int | None

    class Config:
        from_attributes = True


class StatsOut(BaseModel):
    review_count: int
    avg_rating: float | None
    weighted_rating: float | None
    rating_histogram: list

    class Config:
        from_attributes = True


class ItemOut(BaseModel):
    id: str
    slug: str
    name: str
    description: str | None
    image_url: str | None
    attributes: dict
    country_code: str | None
    city: str | None
    lat: float | None = None
    lng: float | None = None
    category: CategoryOut
    stats: StatsOut | None

    class Config:
        from_attributes = True


class ItemIn(BaseModel):
    category_slug: str
    name: str
    description: str | None = None
    attributes: dict = {}
    city: str | None = None
    country_code: str | None = None


def slugify(name: str) -> str:
    return re.sub(r"[^a-z0-9]+", "-", name.lower()).strip("-")[:120]


@router.get("/categories", response_model=list[CategoryOut])
def list_categories(db: Session = Depends(get_db)):
    return db.scalars(select(Category).order_by(Category.id)).all()


@router.get("/search")
def search(q: str, db: Session = Depends(get_db), limit: int = Query(10, le=25)):
    """Unified search over items and review text. LIKE-based for dev; ES later."""
    from app.modules.reviews.models import Review
    from app.modules.reviews.router import ReviewOut

    pattern = f"%{q}%"
    items = db.scalars(
        select(Item)
        .where(Item.status == "active", Item.name.ilike(pattern))
        .limit(limit)
    ).unique().all()
    reviews = db.scalars(
        select(Review)
        .where(
            Review.status == "published",
            Review.visibility == "public",
            (Review.title.ilike(pattern)) | (Review.body.ilike(pattern)),
        )
        .order_by(Review.helpful_count.desc(), Review.created_at.desc())
        .limit(limit)
    ).unique().all()
    return {
        "items": [ItemOut.model_validate(i) for i in items],
        "reviews": [ReviewOut.model_validate(r) for r in reviews],
    }


@router.get("/items", response_model=list[ItemOut])
def list_items(
    db: Session = Depends(get_db),
    category: str | None = None,
    q: str | None = None,
    sort: str = Query("top", pattern="^(top|recent|reviews)$"),
    limit: int = Query(24, le=100),
    offset: int = 0,
):
    stmt = select(Item).join(Item.category).outerjoin(Item.stats).where(Item.status == "active")
    if category:
        stmt = stmt.where(Category.slug == category)
    if q:
        stmt = stmt.where(Item.name.ilike(f"%{q}%"))
    if sort == "top":
        stmt = stmt.order_by(ItemStats.weighted_rating.desc().nulls_last())
    elif sort == "reviews":
        stmt = stmt.order_by(ItemStats.review_count.desc().nulls_last())
    else:
        stmt = stmt.order_by(Item.created_at.desc())
    return db.scalars(stmt.limit(limit).offset(offset)).unique().all()


@router.get("/items/{category_slug}/{item_slug}", response_model=ItemOut)
def get_item(category_slug: str, item_slug: str, db: Session = Depends(get_db)):
    item = db.scalar(
        select(Item).join(Item.category).where(Category.slug == category_slug, Item.slug == item_slug)
    )
    if item is None:
        raise HTTPException(404, "Item not found")
    return item


@router.post("/items", response_model=ItemOut, status_code=201)
def create_item(data: ItemIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    cat = db.scalar(select(Category).where(Category.slug == data.category_slug))
    if cat is None:
        raise HTTPException(404, "Unknown category")
    slug = slugify(data.name)
    if db.scalar(select(Item).where(Item.category_id == cat.id, Item.slug == slug)):
        raise HTTPException(409, "Item already exists in this category")
    item = Item(
        category_id=cat.id,
        slug=slug,
        name=data.name.strip(),
        description=data.description,
        attributes=data.attributes,
        city=data.city,
        country_code=data.country_code,
        created_by=user.id,
    )
    db.add(item)
    db.flush()
    db.add(ItemStats(item_id=item.id))
    db.commit()
    return db.get(Item, item.id)
