// GET /api/admin/feedback?status=new|accepted|rejected   列出反馈（最多 200 条，新的在前）
// POST /api/admin/feedback {id, status}                   修改状态
import type { AdminEnv } from './_middleware';

const STATUS = ['new', 'accepted', 'rejected'];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export const onRequestGet = async ({ request, env }: { request: Request; env: AdminEnv }) => {
	const status = new URL(request.url).searchParams.get('status') ?? 'new';
	if (!STATUS.includes(status)) return json({ error: 'invalid' }, 400);
	const r = await env.DB.prepare('SELECT id, place_id, kind, message, contact, lang, status, created_at FROM feedback WHERE status = ? ORDER BY id DESC LIMIT 200').bind(status).all();
	return json({ items: r.results });
};

export const onRequestPost = async ({ request, env }: { request: Request; env: AdminEnv }) => {
	let b: Record<string, unknown>;
	try {
		b = await request.json();
	} catch {
		return json({ error: 'bad_json' }, 400);
	}
	const id = Number(b.id);
	if (!Number.isInteger(id) || !STATUS.includes(String(b.status))) return json({ error: 'invalid' }, 400);
	await env.DB.prepare('UPDATE feedback SET status = ? WHERE id = ?').bind(String(b.status), id).run();
	return json({ ok: true });
};
