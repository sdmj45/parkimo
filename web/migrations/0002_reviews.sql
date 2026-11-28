-- D1：登录与评价（只新增表，不改动现有表）。不保存邮箱，只保存登录服务商的用户 id 和显示名。
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,               -- 例如 github:12345 / google:67890
  name TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,       -- 会话令牌的 SHA-256，数据库里不存明文
  user_id TEXT NOT NULL,
  expires_at INTEGER NOT NULL,       -- Unix 秒
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions (user_id);
CREATE TABLE IF NOT EXISTS reviews (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  place_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  rating INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 5),
  comment TEXT NOT NULL DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (place_id, user_id)
);
CREATE INDEX IF NOT EXISTS idx_reviews_place ON reviews (place_id, status);
CREATE INDEX IF NOT EXISTS idx_reviews_status ON reviews (status, created_at);
