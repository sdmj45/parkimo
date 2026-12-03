// Cloudflare Pages Function：POST /api/feedback
// 需要绑定：D1 数据库 DB；环境变量（Secret）TURNSTILE_SECRET。未配置时一律拒绝，不接收未经人机验证的内容。
import { cleanVote, decide, submitterHash } from '../_lib/autoconfirm';
import { FID, setFeatureOverride, type RulesDb } from '../_lib/featureOverride';
import { autoDeploy } from '../_lib/autoDeploy';
import type { DispatchEnv } from '../_lib/correction';

interface Env extends DispatchEnv {
	DB: { prepare(sql: string): { bind(...v: unknown[]): { run(): Promise<unknown>; all(): Promise<{ results: unknown[] }> } } };
	TURNSTILE_SECRET?: string;
	RULES?: RulesDb; // 私有规则库：街段反馈自动采纳时写覆盖层
}

const KINDS = ['wrong_info', 'closed', 'missing', 'other'];
const json = (body: unknown, status = 200) =>
	new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
	if (!env.DB || !env.TURNSTILE_SECRET) return json({ error: 'not_configured' }, 503);

	let b: Record<string, unknown>;
	try {
		b = await request.json();
	} catch {
		return json({ error: 'bad_json' }, 400);
	}
	if (b.website) return json({ ok: true }); // 蜜罐字段：机器人填了就假装成功

	const place_id = String(b.place_id ?? '').slice(0, 100);
	const kind = String(b.kind ?? '');
	const message = String(b.message ?? '').trim();
	const contact = String(b.contact ?? '').trim().slice(0, 200) || null;
	const lang = ['fr', 'en', 'zh'].includes(String(b.lang)) ? String(b.lang) : null;
	const num = (v: unknown, lo: number, hi: number) => { const n = Number(v); return v !== undefined && v !== null && v !== '' && Number.isFinite(n) && n >= lo && n <= hi ? n : null; };
	const lat = num(b.lat, 41, 52), lon = num(b.lon, -6, 10); // 街段反馈带位置，后台据此在地图上定位
	// 说明为选填：只要给了结构化建议（收费情况），说明可以为空；否则至少写 3 个字
	const hasVote = !!b.field;
	if (!place_id || !KINDS.includes(kind) || message.length > 2000 || (!hasVote && message.length < 3) || (message.length > 0 && message.length < 3)) return json({ error: 'invalid' }, 400);

	const form = new FormData();
	form.set('secret', env.TURNSTILE_SECRET);
	form.set('response', String(b.token ?? ''));
	const ip = request.headers.get('CF-Connecting-IP');
	if (ip) form.set('remoteip', ip);
	const v = (await (await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form })).json()) as { success?: boolean };
	if (!v.success) return json({ error: 'turnstile_failed' }, 403);

	const vote = b.field ? cleanVote(b.field, b.value) : null;
	if (b.field && !vote) return json({ error: 'invalid' }, 400);
	const submitter = await submitterHash(ip, env.TURNSTILE_SECRET);
	await env.DB.prepare('INSERT INTO feedback (place_id, kind, message, contact, lang, field, value, submitter, lat, lon) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
		.bind(place_id, kind, message, contact, lang, vote?.field ?? null, vote?.value ?? null, submitter, lat, lon)
		.run();
	// 自动确认：失败不影响提交本身（反馈已入库，留在人工队列）
	let auto = false;
	if (vote) {
		try {
			const rows = (await env.DB.prepare("SELECT submitter, value FROM feedback WHERE place_id = ? AND field = ? AND status = 'new' AND submitter != ''").bind(place_id, vote.field).all()).results as { submitter: string; value: string }[];
			const d = decide(rows);
			if (d.action === 'adopt' && FID.test(place_id)) {
				// 街段（图层要素）：只认明确的 免费 / 收费，写私有库覆盖层；没有私有库或值不明确则留在人工队列
				if (vote.field === 'fee' && (d.value === 'free' || d.value === 'paid') && env.RULES) {
					await setFeatureOverride(env.RULES, { id: place_id, fee: d.value, status: 'verified' }, 'auto');
					await env.DB.prepare("UPDATE feedback SET status = 'accepted', auto = 1 WHERE place_id = ? AND field = ? AND status = 'new'").bind(place_id, vote.field).run();
					auto = true;
					await autoDeploy(env).catch(() => {});
				}
			} else if (d.action === 'adopt') {
				await env.DB.prepare("INSERT INTO place_overrides (place_id, field, value, source) VALUES (?, ?, ?, 'auto') ON CONFLICT(place_id, field) DO UPDATE SET value = excluded.value, source = 'auto', updated_at = datetime('now')").bind(place_id, vote.field, d.value).run();
				await env.DB.prepare("UPDATE feedback SET status = 'accepted', auto = 1 WHERE place_id = ? AND field = ? AND status = 'new'").bind(place_id, vote.field).run();
				await env.DB.prepare("INSERT INTO admin_audit (admin, action, target, detail) VALUES ('auto', 'auto_adopt', ?, ?)").bind(`${place_id}:${vote.field}`, d.value).run();
				auto = true;
				await autoDeploy(env).catch(() => {}); // 节流自动部署；失败/被节流时仍留在「未发布」条数
			}
		} catch { /* 留在人工队列 */ }
	}
	return json({ ok: true, auto });
};
