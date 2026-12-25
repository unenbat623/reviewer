-- Dates are ISO 8601 text in UTC; lists and objects are JSON text; booleans are 0 or 1.
-- "search" columns hold lower-cased text, because SQLite only lower-cases ASCII by itself.

CREATE TABLE users (
  id TEXT PRIMARY KEY,
  username TEXT NOT NULL UNIQUE,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT,
  google_sub TEXT UNIQUE,
  token_version INTEGER NOT NULL DEFAULT 0,
  display_name TEXT NOT NULL,
  avatar_url TEXT,
  bio TEXT,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'moderator', 'admin')),
  is_verified INTEGER NOT NULL DEFAULT 0,
  trust_score REAL NOT NULL DEFAULT 50,
  level INTEGER NOT NULL DEFAULT 1,
  xp INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE categories (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL UNIQUE,
  parent_id INTEGER REFERENCES categories(id),
  name TEXT NOT NULL,
  icon TEXT
);

CREATE TABLE items (
  id TEXT PRIMARY KEY,
  category_id INTEGER NOT NULL REFERENCES categories(id),
  slug TEXT NOT NULL,
  name TEXT NOT NULL,
  search TEXT NOT NULL,
  description TEXT,
  image_url TEXT,
  attributes TEXT NOT NULL DEFAULT '{}',
  country_code TEXT,
  city TEXT,
  lat REAL,
  lng REAL,
  status TEXT NOT NULL DEFAULT 'active',
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  review_count INTEGER NOT NULL DEFAULT 0,
  avg_rating REAL,
  weighted_rating REAL,
  rating_histogram TEXT NOT NULL DEFAULT '[0,0,0,0,0]',
  UNIQUE (category_id, slug)
);
CREATE INDEX items_top ON items (category_id, weighted_rating DESC);
CREATE INDEX items_created_by ON items (created_by);

CREATE TABLE reviews (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  title TEXT,
  body TEXT,
  search TEXT NOT NULL DEFAULT '',
  pros TEXT NOT NULL DEFAULT '[]',
  cons TEXT NOT NULL DEFAULT '[]',
  tags TEXT NOT NULL DEFAULT '[]',
  photos TEXT NOT NULL DEFAULT '[]',
  mood TEXT,
  would_recommend INTEGER,
  experienced_on TEXT,
  price_paid REAL,
  currency TEXT,
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'friends', 'private')),
  helpful_count INTEGER NOT NULL DEFAULT 0,
  like_count INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'published',
  created_at TEXT NOT NULL,
  edited_at TEXT,
  UNIQUE (user_id, item_id)
);
CREATE INDEX reviews_item ON reviews (item_id, created_at DESC);
CREATE INDEX reviews_user ON reviews (user_id, created_at DESC);
CREATE INDEX reviews_feed ON reviews (created_at DESC);

CREATE TABLE reactions (
  review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL CHECK (kind IN ('like', 'helpful')),
  created_at TEXT NOT NULL,
  PRIMARY KEY (review_id, kind, user_id)
) WITHOUT ROWID;
CREATE INDEX reactions_user ON reactions (user_id);

CREATE TABLE comments (
  id TEXT PRIMARY KEY,
  review_id TEXT NOT NULL REFERENCES reviews(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  parent_id TEXT REFERENCES comments(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'visible',
  created_at TEXT NOT NULL
);
CREATE INDEX comments_review ON comments (review_id, created_at);
CREATE INDEX comments_user ON comments (user_id);
CREATE INDEX comments_parent ON comments (parent_id);

CREATE TABLE follows (
  follower_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  followee_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (follower_id, followee_id)
) WITHOUT ROWID;
CREATE INDEX follows_followee ON follows (followee_id);

CREATE TABLE notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL,
  actor_id TEXT REFERENCES users(id) ON DELETE CASCADE,
  payload TEXT NOT NULL DEFAULT '{}',
  read_at TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX notifications_user ON notifications (user_id, created_at DESC);
CREATE INDEX notifications_unread ON notifications (user_id) WHERE read_at IS NULL;
CREATE INDEX notifications_actor ON notifications (actor_id);

CREATE TABLE collections (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  description TEXT,
  kind TEXT NOT NULL DEFAULT 'collection' CHECK (kind IN ('collection', 'bucket_list')),
  visibility TEXT NOT NULL DEFAULT 'public' CHECK (visibility IN ('public', 'private')),
  created_at TEXT NOT NULL
);
CREATE INDEX collections_user ON collections (user_id, created_at DESC);

CREATE TABLE collection_entries (
  collection_id TEXT NOT NULL REFERENCES collections(id) ON DELETE CASCADE,
  item_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  note TEXT,
  position INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'done')),
  added_at TEXT NOT NULL,
  PRIMARY KEY (collection_id, item_id)
) WITHOUT ROWID;
CREATE INDEX collection_entries_item ON collection_entries (item_id);

CREATE TABLE communities (
  id TEXT PRIMARY KEY,
  category_id INTEGER REFERENCES categories(id),
  slug TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  description TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE community_members (
  community_id TEXT NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'member',
  joined_at TEXT NOT NULL,
  PRIMARY KEY (community_id, user_id)
) WITHOUT ROWID;
CREATE INDEX community_members_user ON community_members (user_id);

CREATE TABLE posts (
  id TEXT PRIMARY KEY,
  community_id TEXT NOT NULL REFERENCES communities(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  kind TEXT NOT NULL DEFAULT 'discussion' CHECK (kind IN ('discussion', 'question', 'poll')),
  title TEXT NOT NULL,
  body TEXT,
  poll_options TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX posts_community ON posts (community_id, created_at DESC);
CREATE INDEX posts_user ON posts (user_id);

CREATE TABLE poll_votes (
  post_id TEXT NOT NULL REFERENCES posts(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  option_index INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  PRIMARY KEY (post_id, user_id)
) WITHOUT ROWID;
CREATE INDEX poll_votes_user ON poll_votes (user_id);

CREATE TABLE battles (
  id TEXT PRIMARY KEY,
  item_a_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  item_b_id TEXT NOT NULL REFERENCES items(id) ON DELETE CASCADE,
  created_by TEXT REFERENCES users(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL,
  CHECK (item_a_id <> item_b_id)
);
CREATE UNIQUE INDEX battles_pair ON battles (min(item_a_id, item_b_id), max(item_a_id, item_b_id));
CREATE INDEX battles_created ON battles (created_at DESC);
CREATE INDEX battles_item_b ON battles (item_b_id);
CREATE INDEX battles_created_by ON battles (created_by);

-- A withdrawn vote stays as a row without a choice, so voting again earns no second XP.
CREATE TABLE battle_votes (
  battle_id TEXT NOT NULL REFERENCES battles(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  choice TEXT CHECK (choice IN ('a', 'b')),
  created_at TEXT NOT NULL,
  PRIMARY KEY (battle_id, user_id)
) WITHOUT ROWID;
CREATE INDEX battle_votes_user ON battle_votes (user_id);

-- Uploaded photos, to keep each account and the whole bucket within limits.
CREATE TABLE media (
  name TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  size INTEGER NOT NULL,
  created_at TEXT NOT NULL
) WITHOUT ROWID;
CREATE INDEX media_user ON media (user_id, created_at);
