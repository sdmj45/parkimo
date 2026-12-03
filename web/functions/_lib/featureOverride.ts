// 街段图层要素（与前台同一套）的覆盖层：存私有库 parking-rules 的 street_feature_overrides，构建时由 pipeline/export_layers.py 叠加。
// 后台手工修改、后台采纳用户反馈、多人一致自动采纳，都走这里；只入库，点「发布」才部署。
export const FID = /^(st|pst|zn|in|pl)-[\w.-]{1,60}$/;
export type RulesDb = { prepare(sql: string): { bind(...v: unknown[]): { run(): Promise<unknown>; all(): Promise<{ results: unknown[] }> }; all(): Promise<{ results: unknown[] }> } };
export type FeaturePatch = { id: string; revert: true } | { id: string; fee: string | null; status: 'verified' | 'review' };

export const TABLE = "CREATE TABLE IF NOT EXISTS street_feature_overrides (fid TEXT PRIMARY KEY, fee TEXT, status TEXT NOT NULL DEFAULT 'verified', updated_by TEXT, updated_at TEXT)";
export const AUDIT = "CREATE TABLE IF NOT EXISTS admin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, admin TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT, at TEXT NOT NULL DEFAULT (datetime('now')))";

export async function setFeatureOverride(rules: RulesDb, p: FeaturePatch, admin: string): Promise<void> {
	await rules.prepare(TABLE).all();
	await rules.prepare(AUDIT).all();
	if ('revert' in p) {
		await rules.prepare('DELETE FROM street_feature_overrides WHERE fid = ?').bind(p.id).run();
		await rules.prepare("INSERT INTO admin_audit (admin, action, target) VALUES (?, 'feature_revert', ?)").bind(admin, p.id).run();
		return;
	}
	await rules.prepare("INSERT INTO street_feature_overrides (fid, fee, status, updated_by, updated_at) VALUES (?, ?, ?, ?, datetime('now')) ON CONFLICT(fid) DO UPDATE SET fee = excluded.fee, status = excluded.status, updated_by = excluded.updated_by, updated_at = excluded.updated_at").bind(p.id, p.fee, p.status, admin).run();
	await rules.prepare("INSERT INTO admin_audit (admin, action, target, detail) VALUES (?, 'feature_edit', ?, ?)").bind(admin, p.id, JSON.stringify({ fee: p.fee, status: p.status })).run();
}
