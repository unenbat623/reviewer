from datetime import datetime

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import get_current_user, get_optional_user
from app.modules.catalog.models import Item
from app.modules.catalog.router import ItemOut
from app.modules.collections.models import Collection, CollectionEntry
from app.modules.identity.models import User
from app.modules.identity.router import UserOut

router = APIRouter(tags=["collections"])


class CollectionIn(BaseModel):
    title: str = Field(min_length=1, max_length=120)
    description: str | None = None
    kind: str = Field("collection", pattern="^(collection|bucket_list)$")
    visibility: str = Field("public", pattern="^(public|private)$")


class EntryIn(BaseModel):
    item_id: str
    note: str | None = None


class EntryPatch(BaseModel):
    status: str | None = Field(None, pattern="^(todo|done)$")
    note: str | None = None


class EntryOut(BaseModel):
    item: ItemOut
    note: str | None
    status: str
    position: int
    added_at: datetime

    class Config:
        from_attributes = True


class CollectionOut(BaseModel):
    id: str
    title: str
    description: str | None
    kind: str
    visibility: str
    created_at: datetime
    user: UserOut
    entry_count: int = 0
    done_count: int = 0

    class Config:
        from_attributes = True


class CollectionDetail(CollectionOut):
    entries: list[EntryOut] = []


def _with_counts(c: Collection) -> CollectionDetail:
    out = CollectionDetail.model_validate(c)
    out.entry_count = len(c.entries)
    out.done_count = sum(1 for e in c.entries if e.status == "done")
    return out


def _get_owned(db: Session, collection_id: str, user: User) -> Collection:
    c = db.get(Collection, collection_id)
    if c is None or c.user_id != user.id:
        raise HTTPException(404, "Collection not found")
    return c


@router.post("/collections", response_model=CollectionDetail, status_code=201)
def create_collection(data: CollectionIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    c = Collection(user_id=user.id, **data.model_dump())
    db.add(c)
    db.commit()
    return _with_counts(c)


@router.get("/me/collections", response_model=list[CollectionOut])
def my_collections(db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    cs = db.scalars(
        select(Collection).where(Collection.user_id == user.id).order_by(Collection.created_at.desc())
    ).unique().all()
    return [_with_counts(c) for c in cs]


@router.get("/users/{username}/collections", response_model=list[CollectionOut])
def user_collections(
    username: str, db: Session = Depends(get_db), viewer: User | None = Depends(get_optional_user)
):
    owner = db.scalar(select(User).where(func.lower(User.username) == username.lower()))
    if owner is None:
        raise HTTPException(404, "User not found")
    stmt = select(Collection).where(Collection.user_id == owner.id)
    if viewer is None or viewer.id != owner.id:
        stmt = stmt.where(Collection.visibility == "public")
    cs = db.scalars(stmt.order_by(Collection.created_at.desc())).unique().all()
    return [_with_counts(c) for c in cs]


@router.get("/collections/{collection_id}", response_model=CollectionDetail)
def get_collection(
    collection_id: str, db: Session = Depends(get_db), viewer: User | None = Depends(get_optional_user)
):
    c = db.get(Collection, collection_id)
    if c is None or (c.visibility == "private" and (viewer is None or viewer.id != c.user_id)):
        raise HTTPException(404, "Collection not found")
    return _with_counts(c)


@router.delete("/collections/{collection_id}", status_code=204)
def delete_collection(collection_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)):
    db.delete(_get_owned(db, collection_id, user))
    db.commit()


@router.post("/collections/{collection_id}/items", response_model=CollectionDetail, status_code=201)
def add_entry(
    collection_id: str, data: EntryIn, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    c = _get_owned(db, collection_id, user)
    if db.get(Item, data.item_id) is None:
        raise HTTPException(404, "Item not found")
    if db.get(CollectionEntry, (collection_id, data.item_id)):
        raise HTTPException(409, "Item already in this list")
    position = max((e.position for e in c.entries), default=-1) + 1
    db.add(CollectionEntry(collection_id=collection_id, item_id=data.item_id, note=data.note, position=position))
    db.commit()
    db.refresh(c)
    return _with_counts(c)


@router.patch("/collections/{collection_id}/items/{item_id}", response_model=EntryOut)
def patch_entry(
    collection_id: str,
    item_id: str,
    data: EntryPatch,
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    _get_owned(db, collection_id, user)
    entry = db.get(CollectionEntry, (collection_id, item_id))
    if entry is None:
        raise HTTPException(404, "Item not in this list")
    if data.status is not None:
        entry.status = data.status
    if data.note is not None:
        entry.note = data.note
    db.commit()
    return entry


@router.delete("/collections/{collection_id}/items/{item_id}", status_code=204)
def remove_entry(
    collection_id: str, item_id: str, db: Session = Depends(get_db), user: User = Depends(get_current_user)
):
    _get_owned(db, collection_id, user)
    entry = db.get(CollectionEntry, (collection_id, item_id))
    if entry is None:
        raise HTTPException(404, "Item not in this list")
    db.delete(entry)
    db.commit()
