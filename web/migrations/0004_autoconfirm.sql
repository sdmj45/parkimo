-- D1：反馈自动确认 + 管理审计（只新增列/表）
-- 结构化提交：field（fee/spaces）+ value；submitter 为 IP 的加盐哈希（只用于去重"独立提交者"，不可还原）
ALTER TABLE feedback ADD COLUMN field TEXT;
ALTER TABLE feedback ADD COLUMN value TEXT;
ALTER TABLE feedback ADD COLUMN submitter TEXT;
ALTER TABLE feedback ADD COLUMN auto INTEGER NOT NULL DEFAULT 0;   -- 1 = 系统自动采纳
CREATE INDEX IF NOT EXISTS idx_feedback_vote ON feedback (place_id, field);
-- 停车场覆盖层：管理员或自动确认的字段值；构建时由 pipeline/export_places.py 叠加到 places.json（构建产物，不提交）。删除行即撤销。
CREATE TABLE IF NOT EXISTS place_overrides (
  place_id TEXT NOT NULL, field TEXT NOT NULL, value TEXT NOT NULL,
  source TEXT NOT NULL,                                     -- admin:<邮箱> / auto
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (place_id, field)
);
CREATE TABLE IF NOT EXISTS admin_audit (
  id INTEGER PRIMARY KEY AUTOINCREMENT, admin TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT, at TEXT NOT NULL DEFAULT (datetime('now'))
);
