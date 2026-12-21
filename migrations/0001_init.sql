-- Zlevnilo.cz community data. Public pages are static; D1 only holds what changes per user.
-- All money in haléře (INTEGER). Times are ISO-8601 UTC strings.

CREATE TABLE users (
  id INTEGER PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL UNIQUE,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'moderator', 'admin')),
  banned INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE sessions (
  id TEXT PRIMARY KEY,               -- SHA-256 of the cookie token, never the token itself
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

CREATE TABLE login_tokens (
  token_hash TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  next TEXT NOT NULL DEFAULT '/',
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  used_at TEXT
);

-- Deals: imported/editorial deals are mirrored here so votes and comments have a row to point at;
-- community submissions wait here as 'pending' until a moderator approves them.
CREATE TABLE deals (
  id INTEGER PRIMARY KEY,
  slug TEXT NOT NULL,
  kind TEXT NOT NULL DEFAULT 'deal' CHECK (kind IN ('deal', 'coupon', 'freebie')),
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'expired', 'soldout')),
  origin TEXT NOT NULL DEFAULT 'community' CHECK (origin IN ('community', 'import', 'editorial')),
  moderation TEXT NOT NULL DEFAULT 'approved' CHECK (moderation IN ('pending', 'approved', 'rejected')),
  title TEXT NOT NULL,
  price INTEGER,
  comp_kind TEXT CHECK (comp_kind IN ('shop_list', 'next_offer', 'last_check')),
  comp_price INTEGER,
  comp_shops INTEGER,
  comp_next_shop TEXT,
  shipping INTEGER,
  shop TEXT NOT NULL,
  brand TEXT,
  category TEXT NOT NULL,
  ean TEXT,
  author_id INTEGER REFERENCES users(id),
  url TEXT NOT NULL,
  url_norm TEXT NOT NULL,
  affiliate INTEGER NOT NULL DEFAULT 0,
  code TEXT,
  summary TEXT NOT NULL DEFAULT '',
  body TEXT NOT NULL DEFAULT '',
  image TEXT,
  editors_pick INTEGER NOT NULL DEFAULT 0,
  votes_up INTEGER NOT NULL DEFAULT 0,
  votes_down INTEGER NOT NULL DEFAULT 0,
  comments INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL,
  expires_at TEXT,
  checked_at TEXT
);
CREATE INDEX deals_url_norm ON deals(url_norm);
CREATE INDEX deals_ean ON deals(ean) WHERE ean IS NOT NULL;
CREATE INDEX deals_moderation ON deals(moderation, created_at);

-- One vote per account and deal, enforced by the primary key.
CREATE TABLE votes (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  dir INTEGER NOT NULL CHECK (dir IN (1, -1)),
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, deal_id)
) WITHOUT ROWID;

CREATE TABLE saves (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, deal_id)
) WITHOUT ROWID;

CREATE TABLE comments (
  id INTEGER PRIMARY KEY,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  user_id INTEGER NOT NULL REFERENCES users(id),
  parent_id INTEGER REFERENCES comments(id),
  body TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'visible' CHECK (status IN ('visible', 'hidden')),
  created_at TEXT NOT NULL
);
CREATE INDEX comments_deal ON comments(deal_id, created_at);

CREATE TABLE reports (
  id INTEGER PRIMARY KEY,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id),
  reason TEXT NOT NULL CHECK (reason IN ('expired', 'price', 'duplicate', 'spam', 'other')),
  note TEXT NOT NULL DEFAULT '',
  created_at TEXT NOT NULL,
  resolved_at TEXT
);
CREATE INDEX reports_open ON reports(resolved_at, created_at);

-- Price alerts: a keyword (folded, without diacritics) plus optional filters.
CREATE TABLE alerts (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  query TEXT NOT NULL,
  category TEXT,
  max_price INTEGER,
  min_discount INTEGER,
  email INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
CREATE INDEX alerts_user ON alerts(user_id);
CREATE INDEX alerts_active ON alerts(active);

-- UNIQUE(alert_id, deal_id) = the same deal never notifies the same alert twice, even on re-import.
CREATE TABLE notifications (
  id INTEGER PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  alert_id INTEGER NOT NULL REFERENCES alerts(id) ON DELETE CASCADE,
  deal_id INTEGER NOT NULL REFERENCES deals(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  read_at TEXT,
  UNIQUE (alert_id, deal_id)
);
CREATE INDEX notifications_user ON notifications(user_id, created_at);

-- Fixed-window rate limits (key = action:user or action:ip-hash).
CREATE TABLE rate (
  key TEXT PRIMARY KEY,
  window_start INTEGER NOT NULL,
  count INTEGER NOT NULL
) WITHOUT ROWID;

-- Local mail sink (MAIL_MODE=log): nothing leaves the machine.
CREATE TABLE outbox (
  id INTEGER PRIMARY KEY,
  to_email TEXT NOT NULL,
  subject TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT NOT NULL
);
