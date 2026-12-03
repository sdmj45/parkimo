// 街段图层要素（与前台同一套：OSM 路段 / 巴黎 / 区域数据 / 流水线）的后台修改，存私有库 parking-rules 的 street_feature_overrides
// GET  /api/admin/features                        所有修改（后台地图据此即时着色）
// POST /api/admin/features {id, fee:'paid'|'free'} 标收费 / 免费（已核对）
// POST /api/admin/features {id, status:'review'}   标待核实（前台显示灰色）
// POST /api/admin/features {id, revert:true}       撤销
// 构建时 pipeline/export_layers.py 叠加到图层；保存后自动触发部署。
import type { AdminEnv } from './_middleware';
import { dispatchDeploy, type DispatchEnv } from '../../_lib/correction';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });
export const FID = /^(st|pst|zn|in|pl)-[\w.-]{1,60}$/;

export function cleanFeaturePatch(b: Record<string, unknown>): { id: string; revert: true } | { id: string; fee: string | null; status: 'verified' | 'review' } | null {
	const id = String(b.id ?? '');
	if (!FID.test(id)) return null;
	if (b.revert === true) return { id, revert: true };
	if (b.status === 'review') return { id, fee: null, status: 'review' };
	if (b.fee === 'paid' || b.fee === 'free') return { id, fee: b.fee, status: 'verified' };
	return null;
}

const TABLE = 'CREATE TABLE IF NOT EXISTS street_feature_overrides (fid TEXT PRIMARY KEY, fee TEXT, status TEXT NOT NULL DEFAULT \'verified\', updated_by TEXT, updated_at TEXT)';
const AUDIT = 'CREATE TABLE IF NOT EXISTS admin_audit (id INTEGER PRIMARY KEY AUTOINCREMENT, admin TEXT NOT NULL, action TEXT NOT NULL, target TEXT NOT NULL, detail TEXT, at TEXT NOT NULL DEFAULT (datetime(\'now\')))';

export const onRequestGet = async ({ env }: { env: AdminEnv }) => {
	if (!env.RULES) return json({ error: 'not_configured' }, 503);
	await env.RULES.prepare(TABLE).all();
	const r = await env.RULES.prepare('SELECT fid, fee, status FROM street_feature_overrides LIMIT 20000').all();
	return json({ items: r.results });
};

export const onRequestPost = async ({ request, env, data }: { request: Request; env: AdminEnv & DispatchEnv; data: Record<string, unknown> }) => {
	if (!env.RULES) return json({ error: 'not_configured' }, 503);
	let b: Record<string, unknown>;
	try { b = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
	const p = cleanFeaturePatch(b);
	if (!p) return json({ error: 'invalid' }, 400);
	const admin = String(data?.admin ?? 'unknown');
	await env.RULES.prepare(TABLE).all();
	await env.RULES.prepare(AUDIT).all();
	if ('revert' in p) {
		await env.RULES.prepare('DELETE FROM street_feature_overrides WHERE fid = ?').bind(p.id).run();
		await env.RULES.prepare("INSERT INTO admin_audit (admin, action, target) VALUES (?, 'feature_revert', ?)").bind(admin, p.id).run();
	} else {
		await env.RULES.prepare("INSERT INTO street_feature_overrides (fid, fee, status, updated_by, updated_at) VALUES (?, ?, ?, ?, datetime('now')) ON CONFLICT(fid) DO UPDATE SET fee = excluded.fee, status = excluded.status, updated_by = excluded.updated_by, updated_at = excluded.updated_at").bind(p.id, p.fee, p.status, admin).run();
		await env.RULES.prepare("INSERT INTO admin_audit (admin, action, target, detail) VALUES (?, 'feature_edit', ?, ?)").bind(admin, p.id, JSON.stringify({ fee: p.fee, status: p.status })).run();
	}
	return json({ ok: true, deploy: await dispatchDeploy(env) });
};
