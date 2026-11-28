// GET  /api/reviews?place_id=…   已审核通过的评价与平均分（公开）
// POST /api/reviews {place_id, rating 1-5, comment}   需登录；进入"待审核"，每人每个地点一条（再次提交会覆盖并重新审核）
import { enabled, notFound, json, currentUser, sameOrigin, type AuthEnv } from '../_lib/auth';

const DAILY_LIMIT = 10;

export const onRequestGet = async ({ request, env }: { request: Request; env: AuthEnv }) => {
	if (!enabled(env, 'reviews')) return notFound();
	const place = new URL(request.url).searchParams.get('place_id') ?? '';
	if (!place || place.length > 100) return json({ error: 'invalid' }, 400);
	const rows = (await env.DB.prepare("SELECT r.rating AS rating, r.comment AS comment, r.created_at AS created_at, u.name AS name FROM reviews r JOIN users u ON u.id = r.user_id WHERE r.place_id = ? AND r.status = 'approved' ORDER BY r.id DESC LIMIT 50").bind(place).all()).results as { rating: number }[];
	const avg = rows.length ? Math.round((rows.reduce((s, r) => s + r.rating, 0) / rows.length) * 10) / 10 : null;
	return json({ count: rows.length, average: avg, items: rows });
};

export const onRequestPost = async ({ request, env }: { request: Request; env: AuthEnv }) => {
	if (!enabled(env, 'reviews')) return notFound();
	if (!sameOrigin(request)) return json({ error: 'bad_origin' }, 403);
	const user = await currentUser(request, env);
	if (!user) return json({ error: 'login_required' }, 401);
	let b: Record<string, unknown>;
	try { b = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
	const place = String(b.place_id ?? '').slice(0, 100);
	const rating = Number(b.rating);
	const comment = String(b.comment ?? '').trim();
	if (!place || !Number.isInteger(rating) || rating < 1 || rating > 5 || comment.length > 1000) return json({ error: 'invalid' }, 400);
	const today = (await env.DB.prepare("SELECT COUNT(*) AS n FROM reviews WHERE user_id = ? AND created_at >= datetime('now', '-1 day')").bind(user.id).first()) as { n: number };
	if (today.n >= DAILY_LIMIT) return json({ error: 'rate_limited' }, 429);
	await env.DB.prepare("INSERT INTO reviews (place_id, user_id, rating, comment) VALUES (?, ?, ?, ?) ON CONFLICT(place_id, user_id) DO UPDATE SET rating = excluded.rating, comment = excluded.comment, status = 'pending', created_at = datetime('now')").bind(place, user.id, rating, comment).run();
	return json({ ok: true, status: 'pending' });
};
