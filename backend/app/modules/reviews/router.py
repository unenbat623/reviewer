from datetime import date, datetime, timezone

from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.db import get_db
from app.core.security import get_current_user, get_optional_user
from app.modules.catalog.models import Item, ItemStats
from app.modules.catalog.router import ItemOut
from app.modules.identity.models import User
from app.modules.identity.router import UserOut
from app.modules.reviews.models import Comment, Reaction, Review

router = APIRouter(tags=["reviews"])


class ReviewIn(BaseModel):
    item_id: str
    rating: int = Field(ge=1, le=5)
    title: str | None = None
    body: str | None = None
    pros: list[str] = []
    cons: list[str] = []
    tags: list[str] = []
    photos: list[str] = []
    mood: str | None = None
    would_recommend: bool | None = None
    experienced_on: date | None = None
    price_paid: float | None = None
    currency: str | None = None
    visibility: str = Field("public", pattern="^(public|friends|private)$")


class ReviewOut(BaseModel):
    id: str
    rating: int
    title: str | None
    body: str | None
    pros: list
    cons: list
    tags: list
    photos: list
    mood: str | None
    would_recommend: bool | None
    experienced_on: date | None
    price_paid: float | None
    currency: str | None
    visibility: str
    helpful_count: int
    like_count: int
    comment_count: int = 0
    created_at: datetime
    user: UserOut
    item: ItemOut

    class Config:
        from_attributes = True


class CommentIn(BaseModel):
    body: str = Field(min_length=1, max_length=4000)
    parent_id: str | None = None


class CommentOut(BaseModel):
    id: str
    body: str
    parent_id: str | None
    created_at: datetime
    user: UserOut

    class Config:
        from_attributes = True


def _recompute_stats(db: Session, item_id: str) -> None:
    """Trust-weighted mean + Bayesian shrinkage toward the global prior (dossier §14)."""
    db.flush()  # session has autoflush=False; pending review changes must be visible below
    rows = db.execute(
        select(Review.rating, User.trust_score)
        .join(User, Review.user_id == User.id)
        .where(Review.item_id == item_id, Review.status == "published", Review.visibility == "public")
    ).all()
    stats = db.get(ItemStats, item_id) or ItemStats(item_id=item_id)
    hist = [0, 0, 0, 0, 0]
    if rows:
        weights = [max(t, 1.0) / 100.0 for _, t in rows]
        weighted_mean = sum(r * w for (r, _), w in zip(rows, weights)) / sum(weights)
        v = sum(weights)
        m, c = settings.rating_prior_count, settings.rating_prior_mean
        stats.avg_rating = round(sum(r for r, _ in rows) / len(rows), 2)
        stats.weighted_rating = round((v * weighted_mean + m * c) / (v + m), 3)
        for r, _ in rows:
            hist[r - 1] += 1
    else:
        stats.avg_rating = None
        stats.weighted_rating = None
    stats.review_count = len(rows)
    stats.rating_histogram = hist
    db.add(stats)


@router.post("/reviews", response_model=ReviewOut, status_code=201)
def create_review(data: ReviewIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if db.get(Item, data.item_id) is None:
        raise HTTPException(404, "Item not found")
    if db.scalar(select(Review).where(Review.user_id == user.id, Review.item_id == data.item_id)):
        raise HTTPException(409, "You already reviewed this item — edit it instead")
    review = Review(user_id=user.id, **data.model_dump())
    db.add(review)
    user.xp += 25
    user.level = 1 + user.xp // 500
    _recompute_stats(db, data.item_id)
    db.commit()
    return db.get(Review, review.id)


@router.patch("/reviews/{review_id}", response_model=ReviewOut)
def update_review(
    review_id: str, data: ReviewIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    review = db.get(Review, review_id)
    if review is None or review.user_id != user.id:
        raise HTTPException(404, "Review not found")
    for k, v in data.model_dump(exclude={"item_id"}).items():
        setattr(review, k, v)
    review.edited_at = datetime.now(timezone.utc)
    _recompute_stats(db, review.item_id)
    db.commit()
    return review


@router.delete("/reviews/{review_id}", status_code=204)
def delete_review(review_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    review = db.get(Review, review_id)
    if review is None or (review.user_id != user.id and user.role not in ("moderator", "admin")):
        raise HTTPException(404, "Review not found")
    item_id = review.item_id
    db.query(Reaction).filter(Reaction.review_id == review_id).delete()
    db.query(Comment).filter(Comment.review_id == review_id).delete()
    db.delete(review)
    _recompute_stats(db, item_id)
    db.commit()


@router.get("/items/{item_id}/reviews", response_model=list[ReviewOut])
def item_reviews(
    item_id: str,
    db: Session = Depends(get_db),
    sort: str = Query("top", pattern="^(top|recent)$"),
    limit: int = Query(20, le=100),
    offset: int = 0,
):
    stmt = select(Review).where(
        Review.item_id == item_id, Review.status == "published", Review.visibility == "public"
    )
    order = (
        (Review.helpful_count.desc(), Review.created_at.desc())
        if sort == "top"
        else (Review.created_at.desc(),)
    )
    return db.scalars(stmt.order_by(*order).limit(limit).offset(offset)).unique().all()


@router.post("/reviews/{review_id}/reactions/{kind}", status_code=204)
def react(
    review_id: str, kind: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    if kind not in ("like", "helpful"):
        raise HTTPException(422, "kind must be like|helpful")
    review = db.get(Review, review_id)
    if review is None:
        raise HTTPException(404, "Review not found")
    existing = db.get(Reaction, (user.id, review_id, kind))
    if existing:  # toggle off
        db.delete(existing)
        delta = -1
    else:
        db.add(Reaction(user_id=user.id, review_id=review_id, kind=kind))
        delta = 1
    if kind == "like":
        review.like_count = max(0, review.like_count + delta)
    else:
        review.helpful_count = max(0, review.helpful_count + delta)
        author = db.get(User, review.user_id)
        if author and author.id != user.id:
            author.trust_score = min(100.0, max(0.0, author.trust_score + 0.2 * delta))
    if delta > 0:
        from app.modules.social.models import notify

        notify(db, review.user_id, kind, user.id,
               {"review_id": review.id, "item_name": review.item.name})
    db.commit()


@router.get("/reviews/{review_id}/comments", response_model=list[CommentOut])
def list_comments(review_id: str, db: Session = Depends(get_db)):
    return db.scalars(
        select(Comment)
        .where(Comment.review_id == review_id, Comment.status == "visible")
        .order_by(Comment.created_at)
    ).unique().all()


@router.post("/reviews/{review_id}/comments", response_model=CommentOut, status_code=201)
def add_comment(
    review_id: str, data: CommentIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    review = db.get(Review, review_id)
    if review is None:
        raise HTTPException(404, "Review not found")
    comment = Comment(review_id=review_id, user_id=user.id, body=data.body, parent_id=data.parent_id)
    db.add(comment)
    from app.modules.social.models import notify

    notify(db, review.user_id, "comment", user.id,
           {"review_id": review_id, "item_name": review.item.name, "snippet": data.body[:80]})
    db.commit()
    return db.get(Comment, comment.id)


@router.get("/feed", response_model=list[ReviewOut])
def feed(
    db: Session = Depends(get_db),
    user: User | None = Depends(get_optional_user),
    scope: str = Query("all", pattern="^(all|following)$"),
    limit: int = Query(20, le=50),
    offset: int = 0,
):
    stmt = select(Review).where(Review.status == "published", Review.visibility == "public")
    if scope == "following" and user is not None:
        from app.modules.social.models import Follow

        followees = select(Follow.followee_id).where(Follow.follower_id == user.id)
        stmt = stmt.where(Review.user_id.in_(followees))
    return db.scalars(stmt.order_by(Review.created_at.desc()).limit(limit).offset(offset)).unique().all()
