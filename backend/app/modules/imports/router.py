"""CSV history imports — Letterboxd (movies) and Goodreads (books).

Both services export CSV. We match items by slug, create missing catalog
entries, and turn each rated row into a review stamped with its original date.
"""

import csv
import io
from datetime import date, datetime

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.db import get_db
from app.core.security import get_current_user
from app.modules.catalog.models import Category, Item, ItemStats
from app.modules.catalog.router import slugify
from app.modules.identity.models import User
from app.modules.reviews.models import Review
from app.modules.reviews.router import _recompute_stats

router = APIRouter(tags=["imports"])

SOURCES = {
    "letterboxd": {
        "category": "movies",
        "name_cols": ["Name"],
        "rating_cols": ["Rating"],
        "date_cols": ["Watched Date", "Date"],
        "extra": lambda row: {"year": int(row["Year"])} if row.get("Year", "").isdigit() else {},
    },
    "goodreads": {
        "category": "books",
        "name_cols": ["Title"],
        "rating_cols": ["My Rating"],
        "date_cols": ["Date Read"],
        "extra": lambda row: {"author": row["Author"]} if row.get("Author") else {},
    },
}


class ImportResult(BaseModel):
    source: str
    imported: int
    created_items: int
    skipped: int


def _pick(row: dict, cols: list[str]) -> str | None:
    for c in cols:
        v = row.get(c)
        if v and v.strip():
            return v.strip()
    return None


def _parse_date(raw: str | None) -> date | None:
    if not raw:
        return None
    for fmt in ("%Y-%m-%d", "%Y/%m/%d", "%d/%m/%Y", "%m/%d/%Y"):
        try:
            return datetime.strptime(raw, fmt).date()
        except ValueError:
            continue
    return None


@router.post("/imports", response_model=ImportResult, status_code=201)
async def run_import(
    source: str = Form(...),
    file: UploadFile = File(...),
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
):
    spec = SOURCES.get(source)
    if spec is None:
        raise HTTPException(422, f"Unknown source — supported: {', '.join(SOURCES)}")
    raw = await file.read()
    if len(raw) > 2 * 1024 * 1024:
        raise HTTPException(413, "File too large (max 2 MB)")
    try:
        rows = list(csv.DictReader(io.StringIO(raw.decode("utf-8-sig"))))
    except (UnicodeDecodeError, csv.Error):
        raise HTTPException(422, "Could not parse CSV")
    if not rows:
        raise HTTPException(422, "Empty CSV")

    category = db.scalar(select(Category).where(Category.slug == spec["category"]))
    reviewed = set(db.scalars(select(Review.item_id).where(Review.user_id == user.id)).all())

    imported = created = skipped = 0
    touched: set[str] = set()
    for row in rows:
        name = _pick(row, spec["name_cols"])
        raw_rating = _pick(row, spec["rating_cols"])
        if not name or not raw_rating:
            skipped += 1
            continue
        try:
            rating = round(float(raw_rating))
        except ValueError:
            skipped += 1
            continue
        if not 1 <= rating <= 5:
            skipped += 1  # Goodreads exports 0 for unrated shelves
            continue
        slug = slugify(name)
        item = db.scalar(select(Item).where(Item.category_id == category.id, Item.slug == slug))
        if item is None:
            item = Item(
                category_id=category.id, slug=slug, name=name,
                attributes=spec["extra"](row), created_by=user.id,
            )
            db.add(item)
            db.flush()
            db.add(ItemStats(item_id=item.id))
            created += 1
        if item.id in reviewed:
            skipped += 1
            continue
        db.add(Review(
            user_id=user.id, item_id=item.id, rating=rating,
            experienced_on=_parse_date(_pick(row, spec["date_cols"])),
            tags=["imported", source],
            visibility="public",
        ))
        reviewed.add(item.id)
        touched.add(item.id)
        imported += 1

    user.xp += imported * 10
    user.level = 1 + user.xp // 500
    for item_id in touched:
        _recompute_stats(db, item_id)
    db.commit()
    return ImportResult(source=source, imported=imported, created_items=created, skipped=skipped)
