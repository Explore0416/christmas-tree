-- 圣诞树 D1 数据库结构
CREATE TABLE IF NOT EXISTS blessings (
  id TEXT PRIMARY KEY,
  type TEXT NOT NULL,
  text TEXT NOT NULL,
  question TEXT,
  nickname TEXT NOT NULL,
  avatar TEXT NOT NULL DEFAULT '⛄',
  hidden INTEGER NOT NULL DEFAULT 0,
  ts INTEGER NOT NULL,
  tree_slug TEXT NOT NULL DEFAULT ''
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

-- 用户申请（申请自己的圣诞树）
CREATE TABLE IF NOT EXISTS applications (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  contact TEXT NOT NULL,
  reason TEXT NOT NULL,
  token TEXT UNIQUE NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  slug TEXT,
  created INTEGER NOT NULL,
  decided INTEGER
);
CREATE INDEX IF NOT EXISTS idx_app_status ON applications(status);

-- 已创建的子树账号
CREATE TABLE IF NOT EXISTS trees (
  slug TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  contact TEXT,
  title TEXT NOT NULL,
  enabled INTEGER NOT NULL DEFAULT 1,
  public INTEGER NOT NULL DEFAULT 1,
  need_password INTEGER NOT NULL DEFAULT 0,
  view_password TEXT,
  only_hang_url TEXT,
  admin_password_hash TEXT,
  created INTEGER NOT NULL
);

INSERT OR IGNORE INTO visits (day, count) VALUES ('total', 0);
