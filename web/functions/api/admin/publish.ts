// 发布：后台的修改（路段 / 街段图层 / 停车场覆盖）保存后只入库，点「发布」才触发部署，前台才变化。
// GET  /api/admin/publish   {pending, last_published, configured}  未发布的修改条数（按 admin_audit 记录统计）
// POST /api/admin/publish   触发 repository_dispatch(data-changed) → deploy.yml；成功后记下发布时间
// 需要 Pages 的 GITHUB_TOKEN（= 仓库 Secret DISPATCH_TOKEN）和 GITHUB_REPO（= 变量 DISPATCH_REPO）；缺则 503。
import type { AdminEnv } from './_middleware';
import { dispatchDeploy, type DispatchEnv } from '../../_lib/correction';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
const STATE = "CREATE TABLE IF NOT EXISTS admin_state (key TEXT PRIMARY KEY, value TEXT NOT NULL)";
const RULE_ACTIONS = "('segment_edit','segment_revert','feature_edit','feature_revert')";
const PLACE_ACTIONS = "('place_set','place_revert','auto_adopt')";
type Env = AdminEnv & DispatchEnv;

async function lastPublished(env: AdminEnv): Promise<string> {
	await env.DB.prepare(STATE).all();
	const r = (await env.DB.prepare("SELECT value FROM admin_state WHERE key = 'last_published'").all()).results[0] as { value: string } | undefined;
	return r?.value ?? '1970-01-01 00:00:00';
}
const count = async (db: AdminEnv['DB'] | undefined, actions: string, since: string): Promise<number> => {
	if (!db) return 0;
	try {
		const r = (await db.prepare(`SELECT COUNT(*) AS n FROM admin_audit WHERE action IN ${actions} AND at > ?`).bind(since).all()).results[0] as { n: number } | undefined;
		return Number(r?.n ?? 0);
	} catch { return 0; } // 表还不存在 = 没有修改
};

export const onRequestGet = async ({ env }: { env: Env }) => {
	const since = await lastPublished(env);
	const pending = (await count(env.RULES, RULE_ACTIONS, since)) + (await count(env.DB, PLACE_ACTIONS, since));
	return json({ pending, last_published: since === '1970-01-01 00:00:00' ? null : since, configured: !!(env.GITHUB_TOKEN && env.GITHUB_REPO) });
};

export const onRequestPost = async ({ env, data }: { env: Env; data: Record<string, unknown> }) => {
	const d = await dispatchDeploy(env);
	if (d === 'not_configured') return json({ error: 'not_configured' }, 503);
	if (d === 'failed') return json({ error: 'dispatch_failed' }, 502);
	await env.DB.prepare(STATE).all();
	await env.DB.prepare("INSERT INTO admin_state (key, value) VALUES ('last_published', datetime('now')) ON CONFLICT(key) DO UPDATE SET value = excluded.value").run();
	try { await env.DB.prepare("INSERT INTO admin_audit (admin, action, target) VALUES (?, 'publish', 'deploy')").bind(String(data?.admin ?? 'unknown')).run(); } catch { /* 审计失败不影响发布 */ }
	return json({ ok: true });
};
