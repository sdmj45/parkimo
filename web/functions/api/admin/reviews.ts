// GET /api/admin/reviews?status=pending|approved|rejected   评价列表（新的在前，最多 200 条）
// POST /api/admin/reviews {id, status}                      审核（仅管理员；鉴权由 _middleware.ts 完成）
import type { AdminEnv } from './_middleware';

const on = (env: AdminEnv) => (env.FEATURES ?? '').split(',').map((s) => s.trim()).includes('reviews');
const STATUS = ['pending', 'approved', 'rejected'];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export const onRequestGet = async ({ request, env }: { request: Request; env: AdminEnv }) => {
	if (!on(env)) return json({ error: 'not_found' }, 404);
	const status = new URL(request.url).searchParams.get('status') ?? 'pending';
	if (!STATUS.includes(status)) return json({ error: 'invalid' }, 400);
	const r = await env.DB.prepare('SELECT r.id AS id, r.place_id AS place_id, r.rating AS rating, r.comment AS comment, r.status AS status, r.created_at AS created_at, u.name AS name FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.status = ? ORDER BY r.id DESC LIMIT 200').bind(status).all();
	return json({ items: r.results });
};

export const onRequestPost = async ({ request, env }: { request: Request; env: AdminEnv }) => {
	if (!on(env)) return json({ error: 'not_found' }, 404);
	let b: Record<string, unknown>;
	try { b = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
	const id = Number(b.id);
	if (!Number.isInteger(id) || !STATUS.includes(String(b.status))) return json({ error: 'invalid' }, 400);
	await env.DB.prepare('UPDATE reviews SET status = ? WHERE id = ?').bind(String(b.status), id).run();
	return json({ ok: true });
};
