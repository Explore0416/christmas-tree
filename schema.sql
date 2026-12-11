-- 圣诞树 D1 数据库结构
CREATE TABLE IF NOT EXISTS blessings (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  text TEXT NOT NULL,
  question TEXT,
  nickname TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '⛄',
  hidden INTEGER NOT NULL DEFAULT 0,
  ts INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_blessings_ts ON blessings(ts DESC);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS avatars (
  id TEXT PRIMARY KEY,
  mime TEXT NOT NULL,
  data BLOB NOT NULL,
  created INTEGER
);

CREATE TABLE IF NOT EXISTS visits (
  day TEXT PRIMARY KEY,
  count INTEGER NOT NULL
);

INSERT OR IGNORE INTO visits (day, count) VALUES ('total', 0);
