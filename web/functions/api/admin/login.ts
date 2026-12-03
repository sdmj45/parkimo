// GET /api/admin/login → 跳转 GitHub 授权页（一次性 state 存 HttpOnly Cookie）
import { configured, type AdminEnv } from './_middleware';

export const STATE_COOKIE = 'admin_state';
const origin = (request: Request, env: AdminEnv) => (env.SITE_URL ? env.SITE_URL.replace(/\/$/, '') : new URL(request.url).origin);
export { origin as adminOrigin };

export const onRequestGet = async ({ request, env }: { request: Request; env: AdminEnv }) => {
	if (!configured(env)) return new Response(JSON.stringify({ error: 'admin_not_configured' }), { status: 503, headers: { 'content-type': 'application/json' } });
	const state = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(24)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
	const to = new URL('https://github.com/login/oauth/authorize');
	to.search = new URLSearchParams({ client_id: env.ADMIN_GITHUB_CLIENT_ID!, redirect_uri: `${origin(request, env)}/api/admin/callback`, scope: 'read:user', state }).toString();
	return new Response(null, { status: 302, headers: { location: to.toString(), 'cache-control': 'no-store', 'set-cookie': `${STATE_COOKIE}=${state}; Path=/api/admin/callback; Max-Age=600; HttpOnly; Secure; SameSite=Lax` } });
};
