"""Second-wave seed: photos column migration, communities per category, demo battles.

Run:  uv run python seed_social.py   (idempotent)
"""

from sqlalchemy import select, text

from app.core.db import Base, SessionLocal, engine
from app.modules.battles.models import Battle, BattleVote
from app.modules.catalog.models import Category, Item
from app.modules.communities.models import Community, CommunityMember
from app.modules.identity.models import User

BATTLE_PAIRS = [
    ("interstellar", "parasite"),
    ("attack-on-titan", "frieren-beyond-journey-s-end"),
    ("elden-ring", "the-legend-of-zelda-tears-of-the-kingdom"),
    ("ichiran-ramen-shibuya", "modern-nomads"),
]

DESCRIPTIONS = {
    "movies": "Hot takes, rewatches and hidden gems.",
    "anime": "Seasonal talk, manga spoilers tagged.",
    "books": "What you're reading and what it did to you.",
    "games": "Backlogs, builds and boss fights.",
    "restaurants": "Where to actually eat.",
    "travel": "Routes, tips and places worth the trip.",
}


def main() -> None:
    Base.metadata.create_all(engine)
    db = SessionLocal()

    # -- migrate: add photos column to existing reviews table if missing (SQLite dev DBs
    # created before the column existed; fresh create_all already includes it)
    if engine.dialect.name == "sqlite":
        cols = [r[1] for r in db.execute(text("PRAGMA table_info(reviews)")).all()]
        if "photos" not in cols:
            db.execute(text("ALTER TABLE reviews ADD COLUMN photos JSON NOT NULL DEFAULT '[]'"))
            print("migrated: reviews.photos")

    # -- one community per category
    users = {u.username: u for u in db.scalars(select(User)).all()}
    for cat in db.scalars(select(Category)).all():
        if db.scalar(select(Community).where(Community.slug == cat.slug)):
            continue
        c = Community(
            category_id=cat.id,
            slug=cat.slug,
            name=f"{cat.name} Community",
            description=DESCRIPTIONS.get(cat.slug, f"Everything about {cat.name.lower()}."),
        )
        db.add(c)
        db.flush()
        for username in ("demo", "bilguun", "saraa"):
            if username in users:
                db.add(CommunityMember(community_id=c.id, user_id=users[username].id))
                c.member_count += 1
    print("communities seeded")

    # -- demo battles with a few votes
    items = {i.slug: i for i in db.scalars(select(Item)).all()}
    for a_slug, b_slug in BATTLE_PAIRS:
        a, b = items.get(a_slug), items.get(b_slug)
        if not a or not b:
            continue
        exists = db.scalar(
            select(Battle).where(
                ((Battle.item_a_id == a.id) & (Battle.item_b_id == b.id))
                | ((Battle.item_a_id == b.id) & (Battle.item_b_id == a.id))
            )
        )
        if exists:
            continue
        battle = Battle(item_a_id=a.id, item_b_id=b.id, created_by=users.get("demo").id if "demo" in users else None)
        db.add(battle)
        db.flush()
        for username, choice in (("demo", "a"), ("bilguun", "a"), ("saraa", "b")):
            if username in users:
                db.add(BattleVote(battle_id=battle.id, user_id=users[username].id, choice=choice))
    print("battles seeded")

    db.commit()
    print("done")


if __name__ == "__main__":
    main()
