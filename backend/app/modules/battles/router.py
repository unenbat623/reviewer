from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import get_current_user, get_optional_user
from app.modules.battles.models import Battle, BattleVote
from app.modules.catalog.models import Item
from app.modules.catalog.router import ItemOut
from app.modules.identity.models import User

router = APIRouter(tags=["battles"])


class BattleIn(BaseModel):
    item_a_id: str
    item_b_id: str


class VoteIn(BaseModel):
    choice: str = Field(pattern="^(a|b)$")


class BattleOut(BaseModel):
    id: str
    item_a: ItemOut
    item_b: ItemOut
    votes_a: int
    votes_b: int
    my_choice: str | None
    created_at: datetime


def _battle_out(db: Session, b: Battle, viewer: User | None) -> BattleOut:
    counts = dict(
        db.execute(
            select(BattleVote.choice, func.count())
            .where(BattleVote.battle_id == b.id)
            .group_by(BattleVote.choice)
        ).all()
    )
    my = db.get(BattleVote, (b.id, viewer.id)) if viewer else None
    return BattleOut(
        id=b.id,
        item_a=ItemOut.model_validate(b.item_a),
        item_b=ItemOut.model_validate(b.item_b),
        votes_a=counts.get("a", 0),
        votes_b=counts.get("b", 0),
        my_choice=my.choice if my else None,
        created_at=b.created_at,
    )


@router.get("/battles", response_model=list[BattleOut])
def list_battles(db: Session = Depends(get_db), viewer: User | None = Depends(get_optional_user)):
    battles = db.scalars(select(Battle).order_by(Battle.created_at.desc()).limit(30)).unique().all()
    out = [_battle_out(db, b, viewer) for b in battles]
    out.sort(key=lambda b: b.votes_a + b.votes_b, reverse=True)
    return out


@router.post("/battles", response_model=BattleOut, status_code=201)
def create_battle(data: BattleIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    if data.item_a_id == data.item_b_id:
        raise HTTPException(422, "Pick two different items")
    a, b = db.get(Item, data.item_a_id), db.get(Item, data.item_b_id)
    if a is None or b is None:
        raise HTTPException(404, "Item not found")
    existing = db.scalar(
        select(Battle).where(
            ((Battle.item_a_id == a.id) & (Battle.item_b_id == b.id))
            | ((Battle.item_a_id == b.id) & (Battle.item_b_id == a.id))
        )
    )
    if existing:
        raise HTTPException(409, "This battle already exists")
    battle = Battle(item_a_id=a.id, item_b_id=b.id, created_by=user.id)
    db.add(battle)
    db.commit()
    return _battle_out(db, db.get(Battle, battle.id), user)


@router.post("/battles/{battle_id}/vote", response_model=BattleOut)
def vote(
    battle_id: str, data: VoteIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    battle = db.get(Battle, battle_id)
    if battle is None:
        raise HTTPException(404, "Battle not found")
    existing = db.get(BattleVote, (battle_id, user.id))
    if existing:
        if existing.choice == data.choice:  # tap same side again = retract
            db.delete(existing)
        else:
            existing.choice = data.choice
    else:
        db.add(BattleVote(battle_id=battle_id, user_id=user.id, choice=data.choice))
        user.xp += 5
    db.commit()
    return _battle_out(db, battle, user)
