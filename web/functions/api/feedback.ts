// Cloudflare Pages Function：POST /api/feedback
// 需要绑定：D1 数据库 DB；环境变量（Secret）TURNSTILE_SECRET。未配置时一律拒绝，不接收未经人机验证的内容。
interface Env {
	DB: { prepare(sql: string): { bind(...v: unknown[]): { run(): Promise<unknown> } } };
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

	await env.DB.prepare('INSERT INTO feedback (place_id, kind, message, contact, lang) VALUES (?, ?, ?, ?, ?)')
		.bind(place_id, kind, message, contact, lang)
		.run();
	return json({ ok: true });
};
