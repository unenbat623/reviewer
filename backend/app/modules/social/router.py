import asyncio

from fastapi import APIRouter, Depends, HTTPException, WebSocket, WebSocketDisconnect
from pydantic import BaseModel
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import SessionLocal, get_db
from app.core.ws import hub
from app.core.security import get_current_user, get_optional_user
from app.modules.identity.models import User
from app.modules.identity.router import UserOut
from app.modules.reviews.models import Review
from app.modules.reviews.router import ReviewOut
from app.modules.social.models import Follow, Notification, notify

router = APIRouter(tags=["social"])


class NotificationOut(BaseModel):
    id: str
    kind: str
    payload: dict
    read_at: str | None = None
    created_at: str
    actor: UserOut | None

    class Config:
        from_attributes = True

    @classmethod
    def from_orm_row(cls, n: Notification) -> "NotificationOut":
        return cls(
            id=n.id, kind=n.kind, payload=n.payload,
            read_at=n.read_at.isoformat() if n.read_at else None,
            created_at=n.created_at.isoformat(),
            actor=UserOut.model_validate(n.actor) if n.actor else None,
        )


class NotificationsPage(BaseModel):
    unread_count: int
    notifications: list[NotificationOut]


@router.get("/me/notifications", response_model=NotificationsPage)
def my_notifications(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    rows = db.scalars(
        select(Notification).where(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc()).limit(50)
    ).unique().all()
    unread = db.scalar(
        select(func.count()).where(Notification.user_id == user.id, Notification.read_at.is_(None))
    ) or 0
    return NotificationsPage(
        unread_count=unread, notifications=[NotificationOut.from_orm_row(n) for n in rows]
    )


def _unread_count(user_id: str) -> int:
    with SessionLocal() as db:
        return db.scalar(
            select(func.count()).where(Notification.user_id == user_id, Notification.read_at.is_(None))
        ) or 0


@router.websocket("/ws")
async def notifications_ws(websocket: WebSocket, token: str):
    from app.core.security import _decode

    try:
        user_id = _decode(token)
    except HTTPException:
        await websocket.close(code=4401)
        return
    await websocket.accept()
    q: asyncio.Queue = asyncio.Queue()
    hub.register(user_id, q)
    try:
        await websocket.send_json({"unread": _unread_count(user_id)})
        while True:
            await q.get()
            await websocket.send_json({"unread": _unread_count(user_id)})
    except WebSocketDisconnect:
        pass
    finally:
        hub.unregister(user_id, q)


@router.post("/me/notifications/read", status_code=204)
def mark_all_read(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    from app.modules.identity.models import utcnow

    db.query(Notification).filter(
        Notification.user_id == user.id, Notification.read_at.is_(None)
    ).update({"read_at": utcnow()})
    db.commit()
    hub.push(user.id)  # sync other open tabs/devices


class ProfileOut(BaseModel):
    user: UserOut
    review_count: int
    follower_count: int
    following_count: int
    is_following: bool


@router.get("/users/{username}", response_model=ProfileOut)
def profile(username: str, db: Session = Depends(get_db), viewer: User | None = Depends(get_optional_user)):
    user = db.scalar(select(User).where(func.lower(User.username) == username.lower()))
    if user is None or user.deleted_at is not None:
        raise HTTPException(404, "User not found")
    return ProfileOut(
        user=UserOut.model_validate(user),
        review_count=db.scalar(select(func.count()).where(Review.user_id == user.id)) or 0,
        follower_count=db.scalar(select(func.count()).where(Follow.followee_id == user.id)) or 0,
        following_count=db.scalar(select(func.count()).where(Follow.follower_id == user.id)) or 0,
        is_following=bool(
            viewer and db.get(Follow, (viewer.id, user.id))
        ),
    )


@router.get("/users/{username}/reviews", response_model=list[ReviewOut])
def user_reviews(username: str, db: Session = Depends(get_db), viewer: User | None = Depends(get_optional_user)):
    user = db.scalar(select(User).where(func.lower(User.username) == username.lower()))
    if user is None:
        raise HTTPException(404, "User not found")
    stmt = select(Review).where(Review.user_id == user.id, Review.status == "published")
    if viewer is None or viewer.id != user.id:
        stmt = stmt.where(Review.visibility == "public")
    return db.scalars(stmt.order_by(Review.created_at.desc()).limit(50)).unique().all()


@router.post("/users/{username}/follow", status_code=204)
def toggle_follow(username: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    target = db.scalar(select(User).where(func.lower(User.username) == username.lower()))
    if target is None:
        raise HTTPException(404, "User not found")
    if target.id == user.id:
        raise HTTPException(422, "Cannot follow yourself")
    existing = db.get(Follow, (user.id, target.id))
    if existing:
        db.delete(existing)
    else:
        db.add(Follow(follower_id=user.id, followee_id=target.id))
        notify(db, target.id, "follow", user.id, {"username": user.username})
    db.commit()


@router.get("/me/passport", response_model=list[ReviewOut])
def passport(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
    year: int | None = None,
    category: str | None = None,
):
    from app.modules.catalog.models import Category, Item

    stmt = (
        select(Review)
        .join(Review.item)
        .where(Review.user_id == user.id, Review.status == "published")
    )
    if year:
        anchor = func.coalesce(Review.experienced_on, Review.created_at)
        stmt = stmt.where(func.strftime("%Y", anchor) == str(year)) if db.bind.dialect.name == "sqlite" \
            else stmt.where(func.extract("year", anchor) == year)
    if category:
        stmt = stmt.join(Item.category).where(Category.slug == category)
    return db.scalars(
        stmt.order_by(func.coalesce(Review.experienced_on, Review.created_at).desc())
    ).unique().all()
