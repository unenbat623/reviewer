from datetime import datetime

from sqlalchemy import JSON, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, Session, mapped_column, relationship

from app.core.db import Base
from app.modules.identity.models import User, gen_uuid, utcnow


class Follow(Base):
    __tablename__ = "follows"

    follower_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    followee_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)


class Notification(Base):
    __tablename__ = "notifications"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), index=True)  # recipient
    kind: Mapped[str] = mapped_column(String(20))  # follow|like|helpful|comment
    actor_id: Mapped[str | None] = mapped_column(ForeignKey("users.id"), default=None)
    payload: Mapped[dict] = mapped_column(JSON, default=dict)  # review_id, item name, snippet…
    read_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    actor: Mapped[User | None] = relationship(foreign_keys=[actor_id], lazy="joined")


def notify(db: Session, user_id: str, kind: str, actor_id: str | None, payload: dict) -> None:
    """No-op when acting on your own content."""
    if actor_id == user_id:
        return
    db.add(Notification(user_id=user_id, kind=kind, actor_id=actor_id, payload=payload))
    from app.core.ws import hub

    hub.push(user_id)  # delayed signal; fires after the surrounding commit
