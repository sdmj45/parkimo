// POST /api/admin/logout → 清除会话 Cookie（需同源 Origin）
import { SESSION_COOKIE } from './_middleware';

export const onRequestPost = async ({ request }: { request: Request }) => {
	const o = request.headers.get('origin');
	let same = false;
	try { same = !!o && new URL(o).host === new URL(request.url).host; } catch { /* 忽略 */ }
	if (!same) return new Response(JSON.stringify({ error: 'bad_origin' }), { status: 403, headers: { 'content-type': 'application/json' } });
	return new Response(JSON.stringify({ ok: true }), { headers: { 'content-type': 'application/json', 'set-cookie': `${SESSION_COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Lax` } });
};
