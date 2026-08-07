"""Attach real imagery + coordinates to seeded items.

Posters/photos come from the Wikipedia pageimages API (thumbnails hosted on
upload.wikimedia.org, hotlink-friendly). Every URL is verified with a HEAD
request before being stored; items with no verifiable image keep the styled
category-gradient fallback in the UI.

Run:  uv run python update_images.py
"""

import time

import httpx

from app.core.db import SessionLocal
from app.modules.catalog.models import Item

UA = {"User-Agent": "LifeReview/0.1 (dev seed script)"}

# item slug -> Wikipedia page title candidates (first that yields an image wins)
WIKI_TITLES: dict[str, list[str]] = {
    "interstellar": ["Interstellar (film)"],
    "parasite": ["Parasite (2019 film)"],
    "spirited-away": ["Spirited Away"],
    "attack-on-titan": ["Attack on Titan"],
    "frieren-beyond-journey-s-end": ["Frieren"],
    "fullmetal-alchemist-brotherhood": ["Fullmetal Alchemist: Brotherhood", "Fullmetal Alchemist"],
    "atomic-habits": ["Atomic Habits"],
    "dune": ["Dune (novel)"],
    "elden-ring": ["Elden Ring"],
    "the-legend-of-zelda-tears-of-the-kingdom": ["The Legend of Zelda: Tears of the Kingdom"],
    "ichiran-ramen-shibuya": ["Ichiran"],
    "tom-n-toms-central-tower": ["Tom N Toms"],
    "kharkhorin-erdene-zuu": ["Erdene Zuu Monastery", "Kharkhorin"],
    "fushimi-inari-shrine": ["Fushimi Inari-taisha"],
    "iphone-17-pro": ["IPhone 17 Pro", "IPhone 17"],
    "random-access-memories": ["Random Access Memories"],
    "modern-nomads": ["Mongolian cuisine"],  # no own article; national-dish photo fits
}

COORDS: dict[str, tuple[float, float]] = {
    "fushimi-inari-shrine": (34.9671, 135.7727),
    "kharkhorin-erdene-zuu": (47.2011, 102.8456),
    "ichiran-ramen-shibuya": (35.6613, 139.7007),
    "modern-nomads": (47.9203, 106.9257),
    "tom-n-toms-central-tower": (47.9187, 106.9200),
}


def wiki_thumb(client: httpx.Client, title: str) -> str | None:
    for attempt in range(3):
        r = client.get(
            "https://en.wikipedia.org/w/api.php",
            params={
                "action": "query",
                "titles": title,
                "prop": "pageimages",
                "format": "json",
                "pithumbsize": 640,
                "pilicense": "any",  # include fair-use posters/covers, not only free media
                "redirects": 1,
            },
        )
        if r.status_code == 429:
            time.sleep(15 * (attempt + 1))
            continue
        r.raise_for_status()
        pages = r.json().get("query", {}).get("pages", {})
        for page in pages.values():
            url = page.get("thumbnail", {}).get("source")
            if url:
                return url
        return None
    return None


def verify(client: httpx.Client, url: str) -> bool:
    try:
        return client.head(url, follow_redirects=True).status_code == 200
    except httpx.HTTPError:
        return False


def main() -> None:
    db = SessionLocal()
    ok, missed = 0, []
    with httpx.Client(headers=UA, timeout=15) as client:
        for item in db.query(Item).all():
            if item.slug in COORDS:
                item.lat, item.lng = COORDS[item.slug]
            if item.image_url:
                ok += 1
                continue
            url = None
            for title in WIKI_TITLES.get(item.slug, []):
                time.sleep(4)  # stay under Wikipedia rate limits (shared hosting IPs throttle hard)
                url = wiki_thumb(client, title)
                if url and verify(client, url):
                    break
                url = None
            if url:
                item.image_url = url
                ok += 1
                print(f"  ✓ {item.slug}")
            else:
                missed.append(item.slug)
                print(f"  ✗ {item.slug} (fallback art)")
    db.commit()
    print(f"\n{ok} items with images, {len(missed)} on fallback: {missed}")


if __name__ == "__main__":
    main()
