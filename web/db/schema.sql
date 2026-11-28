-- D1 表结构：纠错反馈（匿名可提交）
CREATE TABLE IF NOT EXISTS feedback (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  place_id TEXT NOT NULL,
  kind TEXT NOT NULL CHECK (kind IN ('wrong_info', 'closed', 'missing', 'other')),
  message TEXT NOT NULL,
  contact TEXT,
  lang TEXT,
  status TEXT NOT NULL DEFAULT 'new' CHECK (status IN ('new', 'accepted', 'rejected')),
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX IF NOT EXISTS idx_feedback_place ON feedback (place_id);
CREATE INDEX IF NOT EXISTS idx_feedback_status ON feedback (status, created_at);
