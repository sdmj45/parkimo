// POST /api/auth/logout  → 删除服务端会话并清 Cookie
import { enabled, notFound, json, readCookie, setCookie, sha256, sameOrigin, type AuthEnv } from '../../_lib/auth';

export const onRequestPost = async ({ request, env }: { request: Request; env: AuthEnv }) => {
	if (!enabled(env, 'reviews')) return notFound();
	if (!sameOrigin(request)) return json({ error: 'bad_origin' }, 403);
	const t = readCookie(request, 'session');
	if (t) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(t)).run();
	return json({ ok: true }, 200, { 'set-cookie': setCookie('session', '', 0) });
};
