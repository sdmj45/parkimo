// 停车场字段覆盖层（公开库 DB 的 place_overrides）：自动确认写入的 + 管理员手工设置的
// GET  /api/admin/places                           最近 200 条覆盖
// POST /api/admin/places {place_id, field, value}  手工设置（立即生效，下次部署进数据）
// POST /api/admin/places {place_id, field, revert:true}   撤销（含撤销自动采纳）
import type { AdminEnv } from './_middleware';
import { cleanVote } from '../../_lib/autoconfirm';
import { dispatchDeploy, type DispatchEnv } from '../../_lib/correction';

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export const onRequestGet = async ({ env }: { env: AdminEnv }) => {
	const r = await env.DB.prepare('SELECT place_id, field, value, source, updated_at FROM place_overrides ORDER BY updated_at DESC LIMIT 200').all();
	return json({ items: r.results });
};

export const onRequestPost = async ({ request, env, data }: { request: Request; env: AdminEnv & DispatchEnv; data: Record<string, unknown> }) => {
	let b: Record<string, unknown>;
	try { b = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
	const place_id = String(b.place_id ?? '').slice(0, 100);
	if (!place_id) return json({ error: 'invalid' }, 400);
	const admin = String(data?.admin ?? 'unknown');
	if (b.revert) {
		if (!['fee', 'spaces'].includes(String(b.field))) return json({ error: 'invalid' }, 400);
		await env.DB.prepare('DELETE FROM place_overrides WHERE place_id = ? AND field = ?').bind(place_id, String(b.field)).run();
		await env.DB.prepare("INSERT INTO admin_audit (admin, action, target) VALUES (?, 'place_revert', ?)").bind(admin, `${place_id}:${b.field}`).run();
	} else {
		const v = cleanVote(b.field, b.value);
		if (!v) return json({ error: 'invalid' }, 400);
		await env.DB.prepare("INSERT INTO place_overrides (place_id, field, value, source) VALUES (?, ?, ?, ?) ON CONFLICT(place_id, field) DO UPDATE SET value = excluded.value, source = excluded.source, updated_at = datetime('now')").bind(place_id, v.field, v.value, `admin:${admin}`).run();
		await env.DB.prepare("INSERT INTO admin_audit (admin, action, target, detail) VALUES (?, 'place_set', ?, ?)").bind(admin, `${place_id}:${v.field}`, v.value).run();
	}
	return json({ ok: true, deploy: await dispatchDeploy(env) });
};
