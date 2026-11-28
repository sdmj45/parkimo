-- D1：照片（只新增表）。图片文件存在 R2，数据库只存元数据；审核通过前不公开。
CREATE TABLE IF NOT EXISTS photos (
  id TEXT PRIMARY KEY,               -- 随机 id，也是 R2 对象名的一部分
  place_id TEXT NOT NULL,
  user_id TEXT NOT NULL,
  ext TEXT NOT NULL CHECK (ext IN ('jpg', 'png', 'webp')),
  bytes INTEGER NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_photos_place ON photos (place_id, status);
CREATE INDEX IF NOT EXISTS idx_photos_status ON photos (status, created_at);
