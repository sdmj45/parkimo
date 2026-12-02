// Cloudflare Pages Function：POST /api/feedback
// 需要绑定：D1 数据库 DB；环境变量（Secret）TURNSTILE_SECRET。未配置时一律拒绝，不接收未经人机验证的内容。
import { cleanVote, decide, submitterHash } from '../_lib/autoconfirm';
import { dispatchDeploy, type DispatchEnv } from '../_lib/correction';

interface Env extends DispatchEnv {
	DB: { prepare(sql: string): { bind(...v: unknown[]): { run(): Promise<unknown>; all(): Promise<{ results: unknown[] }> } } };
	TURNSTILE_SECRET?: string;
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
	if (!place_id || !KINDS.includes(kind) || message.length < 3 || message.length > 2000) return json({ error: 'invalid' }, 400);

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
	await env.DB.prepare('INSERT INTO feedback (place_id, kind, message, contact, lang, field, value, submitter) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
		.bind(place_id, kind, message, contact, lang, vote?.field ?? null, vote?.value ?? null, submitter)
		.run();
	// 自动确认：失败不影响提交本身（反馈已入库，留在人工队列）
	let auto = false;
	if (vote) {
		try {
			const rows = (await env.DB.prepare("SELECT submitter, value FROM feedback WHERE place_id = ? AND field = ? AND status = 'new' AND submitter != ''").bind(place_id, vote.field).all()).results as { submitter: string; value: string }[];
			const d = decide(rows);
			if (d.action === 'adopt') {
				await env.DB.prepare("INSERT INTO place_overrides (place_id, field, value, source) VALUES (?, ?, ?, 'auto') ON CONFLICT(place_id, field) DO UPDATE SET value = excluded.value, source = 'auto', updated_at = datetime('now')").bind(place_id, vote.field, d.value).run();
				await env.DB.prepare("UPDATE feedback SET status = 'accepted', auto = 1 WHERE place_id = ? AND field = ? AND status = 'new'").bind(place_id, vote.field).run();
				await env.DB.prepare("INSERT INTO admin_audit (admin, action, target, detail) VALUES ('auto', 'auto_adopt', ?, ?)").bind(`${place_id}:${vote.field}`, d.value).run();
				await dispatchDeploy(env);
				auto = true;
			}
		} catch { /* 留在人工队列 */ }
	}
	return json({ ok: true, auto });
};
