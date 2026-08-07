from datetime import datetime

from sqlalchemy import CheckConstraint, DateTime, ForeignKey, String
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.db import Base
from app.modules.catalog.models import Item
from app.modules.identity.models import gen_uuid, utcnow


class Battle(Base):
    __tablename__ = "battles"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=gen_uuid)
    item_a_id: Mapped[str] = mapped_column(ForeignKey("items.id"))
    item_b_id: Mapped[str] = mapped_column(ForeignKey("items.id"))
    created_by: Mapped[str | None] = mapped_column(ForeignKey("users.id"), default=None)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, index=True)

    item_a: Mapped[Item] = relationship(foreign_keys=[item_a_id], lazy="joined")
    item_b: Mapped[Item] = relationship(foreign_keys=[item_b_id], lazy="joined")


class BattleVote(Base):
    __tablename__ = "battle_votes"
    __table_args__ = (CheckConstraint("choice IN ('a','b')"),)

    battle_id: Mapped[str] = mapped_column(ForeignKey("battles.id"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id"), primary_key=True)
    choice: Mapped[str] = mapped_column(String(1))
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow)
