"""Seed the dev database: categories, launch-vertical items, demo users and reviews.

Run:  uv run python seed.py
"""

from datetime import date

from app.core.db import Base, SessionLocal, engine
from app.core.security import hash_password
from app.modules.catalog.models import Category, Item, ItemStats
from app.modules.catalog.router import slugify
from app.modules.identity.models import User
from app.modules.reviews.models import Review
from app.modules.reviews.router import _recompute_stats
from app.modules.social.models import Follow

CATEGORIES = [
    (1, "movies", "Movies", "🎬"),
    (2, "tv-shows", "TV Shows", "📺"),
    (3, "anime", "Anime", "🌸"),
    (4, "books", "Books", "📚"),
    (5, "games", "Games", "🎮"),
    (6, "restaurants", "Restaurants", "🍜"),
    (7, "cafes", "Cafes", "☕"),
    (8, "travel", "Places", "🗺️"),
    (9, "products", "Products", "📱"),
    (10, "music", "Music", "🎵"),
]

ITEMS = [
    ("movies", "Interstellar", {"year": 2014, "director": "Christopher Nolan"}, None, None),
    ("movies", "Parasite", {"year": 2019, "director": "Bong Joon-ho"}, None, None),
    ("movies", "Spirited Away", {"year": 2001, "director": "Hayao Miyazaki"}, None, None),
    ("anime", "Attack on Titan", {"episodes": 87, "studio": "MAPPA / WIT"}, None, None),
    ("anime", "Frieren: Beyond Journey's End", {"episodes": 28, "studio": "Madhouse"}, None, None),
    ("anime", "Fullmetal Alchemist: Brotherhood", {"episodes": 64, "studio": "Bones"}, None, None),
    ("books", "Atomic Habits", {"author": "James Clear", "year": 2018}, None, None),
    ("books", "Dune", {"author": "Frank Herbert", "year": 1965}, None, None),
    ("games", "Elden Ring", {"platform": "PC/PS5/Xbox", "year": 2022}, None, None),
    ("games", "The Legend of Zelda: Tears of the Kingdom", {"platform": "Switch", "year": 2023}, None, None),
    ("restaurants", "Modern Nomads", {"cuisine": "Mongolian"}, "Ulaanbaatar", "MN"),
    ("restaurants", "Ichiran Ramen Shibuya", {"cuisine": "Ramen"}, "Tokyo", "JP"),
    ("cafes", "Tom N Toms Central Tower", {"wifi": True}, "Ulaanbaatar", "MN"),
    ("travel", "Kharkhorin & Erdene Zuu", {"type": "Historic site"}, "Kharkhorin", "MN"),
    ("travel", "Fushimi Inari Shrine", {"type": "Shrine"}, "Kyoto", "JP"),
    ("products", "iPhone 17 Pro", {"brand": "Apple", "year": 2025}, None, None),
    ("music", "Random Access Memories", {"artist": "Daft Punk", "year": 2013}, None, None),
]

USERS = [
    ("demo", "demo@lifereview.app", "Demo User", "Reviewing everything I experience.", 72.0),
    ("bilguun", "bilguun@example.com", "Bilguun", "Film & anime enjoyer", 61.0),
    ("saraa", "saraa@example.com", "Saraa", "Travel + food. UB based.", 68.0),
]

REVIEWS = [
    ("demo", "movies", "interstellar", 5, "A decade later, still unmatched",
     "The docking scene alone is worth the ticket. Hans Zimmer's organ still gives me chills.",
     ["Visuals", "Score", "Emotional core"], ["Third act exposition"], date(2025, 11, 2), "awe"),
    ("demo", "anime", "frieren-beyond-journey-s-end", 5, "Quiet, patient, perfect",
     "A fantasy about grief and time that trusts its audience. Best anime of the decade so far.",
     ["Pacing", "Atmosphere"], [], date(2026, 1, 15), "cozy"),
    ("demo", "restaurants", "modern-nomads", 4, "Best khorkhog in the city",
     "Great for taking foreign guests — the khorkhog and buuz are consistently good.",
     ["Authentic menu", "Service"], ["Gets loud on weekends"], date(2026, 6, 20), "happy"),
    ("bilguun", "movies", "interstellar", 5, "Cinema at its peak", "Nolan's best. No notes.",
     ["Everything"], [], date(2024, 8, 10), "awe"),
    ("bilguun", "anime", "attack-on-titan", 4, "Messy ending, incredible ride",
     "Seasons 1-3 are flawless television. The finale divides people for a reason.",
     ["Worldbuilding", "Music"], ["Rushed final arc"], date(2024, 12, 1), "intense"),
    ("bilguun", "games", "elden-ring", 5, "GOTY forever",
     "150 hours in and still finding secrets. FromSoftware's open world formula just works.",
     ["Exploration", "Boss design"], ["Performance on launch"], date(2025, 3, 5), "hyped"),
    ("saraa", "restaurants", "ichiran-ramen-shibuya", 5, "Worth the queue",
     "Solo booth ramen at 1am after Shibuya crossing — a core memory. Order extra chashu.",
     ["Broth", "Experience"], ["30 min queue"], date(2025, 10, 12), "happy"),
    ("saraa", "travel", "fushimi-inari-shrine", 5, "Go at sunrise",
     "We started at 6am and had the top gates to ourselves. By 9am it's a crowd river.",
     ["Free", "Unforgettable views"], ["Crowds after 9am"], date(2025, 10, 14), "awe"),
    ("saraa", "cafes", "tom-n-toms-central-tower", 3, "Fine for meetings",
     "Reliable wifi and seating, coffee is average. It's a workspace, not a café experience.",
     ["Location", "Wifi"], ["Coffee quality", "Price"], date(2026, 7, 1), "neutral"),
    ("saraa", "travel", "kharkhorin-erdene-zuu", 5, "Every Mongolian should go once",
     "The drive is long but standing inside Erdene Zuu at sunset is worth every kilometer.",
     ["History", "Scenery"], ["Road quality"], date(2025, 7, 18), "proud"),
]


def main() -> None:
    Base.metadata.create_all(engine)
    db = SessionLocal()
    if db.query(Category).count():
        print("Already seeded — skipping.")
        return

    for id_, slug, name, icon in CATEGORIES:
        db.add(Category(id=id_, slug=slug, name=name, icon=icon))

    items: dict[tuple[str, str], Item] = {}
    for cat_slug, name, attrs, city, cc in ITEMS:
        cat_id = next(c[0] for c in CATEGORIES if c[1] == cat_slug)
        item = Item(category_id=cat_id, slug=slugify(name), name=name, attributes=attrs, city=city, country_code=cc)
        db.add(item)
        db.flush()
        db.add(ItemStats(item_id=item.id))
        items[(cat_slug, item.slug)] = item

    users: dict[str, User] = {}
    for username, email, display, bio, trust in USERS:
        u = User(username=username, email=email, password_hash=hash_password("password123"),
                 display_name=display, bio=bio, trust_score=trust)
        db.add(u)
        users[username] = u
    db.flush()

    db.add(Follow(follower_id=users["demo"].id, followee_id=users["saraa"].id))
    db.add(Follow(follower_id=users["demo"].id, followee_id=users["bilguun"].id))
    db.add(Follow(follower_id=users["bilguun"].id, followee_id=users["demo"].id))

    for username, cat, slug, rating, title, body, pros, cons, when, mood in REVIEWS:
        item = items[(cat, slug)]
        db.add(Review(user_id=users[username].id, item_id=item.id, rating=rating, title=title,
                      body=body, pros=pros, cons=cons, experienced_on=when, mood=mood,
                      would_recommend=rating >= 4))
        users[username].xp += 25

    for u in users.values():
        u.level = 1 + u.xp // 500
    db.flush()
    for item in items.values():
        _recompute_stats(db, item.id)
    db.commit()
    print(f"Seeded {len(CATEGORIES)} categories, {len(ITEMS)} items, {len(USERS)} users, {len(REVIEWS)} reviews.")
    print("Demo login: demo@lifereview.app / password123")


if __name__ == "__main__":
    main()
