// 自动采纳后的节流部署：10 分钟内最多触发一次，避免连续采纳造成重复构建。
// 被节流跳过的修改仍在「未发布」条数里，由下一次自动部署或管理员点「发布」带上。
import { dispatchDeploy, type DispatchEnv } from './correction';

export const AUTO_DEPLOY_GAP_MIN = 10;
type Db = { prepare(sql: string): { bind(...v: unknown[]): { run(): Promise<unknown>; all(): Promise<{ results: unknown[] }> }; all(): Promise<{ results: unknown[] }> } };

export async function autoDeploy(env: DispatchEnv & { DB: Db }): Promise<'sent' | 'throttled' | 'not_configured' | 'failed'> {
	const db = env.DB;
	await db.prepare('CREATE TABLE IF NOT EXISTS admin_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)').all();
	// 原子占位：仅当距上次自动部署 ≥10 分钟才写入，抢不到就是被节流
	const claim = (await db.prepare(
		`INSERT INTO admin_state (key, value) VALUES ('auto_deploy_at', datetime('now'))
		 ON CONFLICT(key) DO UPDATE SET value = datetime('now') WHERE datetime(admin_state.value, '+${AUTO_DEPLOY_GAP_MIN} minutes') <= datetime('now')
		 RETURNING key`
	).all()).results;
	if (!claim.length) return 'throttled';
	const d = await dispatchDeploy(env);
	if (d === 'sent') {
		await db.prepare("INSERT INTO admin_state (key, value) VALUES ('last_published', datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run();
		try { await db.prepare("INSERT INTO admin_audit (admin, action, target) VALUES ('auto', 'publish', 'deploy')").run(); } catch { /* 审计失败不影响 */ }
		return 'sent';
	}
	// 没发出去就释放占位，下次还能触发
	await db.prepare("DELETE FROM admin_state WHERE key = 'auto_deploy_at'").run();
	return d;
}
