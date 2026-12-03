// GET /api/admin/callback?code=&state= → 校验 state，换令牌，读 GitHub 数字 id，在白名单内则写会话 Cookie 并回到 /admin
import { configured, parseAdmins, signSession, SESSION_COOKIE, SESSION_SECONDS, type AdminEnv } from './_middleware';
import { STATE_COOKIE, adminOrigin } from './login';

const fail = (status: number, error: string) => new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

export const onRequestGet = async ({ request, env }: { request: Request; env: AdminEnv }) => {
	if (!configured(env)) return fail(503, 'admin_not_configured');
	const url = new URL(request.url);
	const expected = (request.headers.get('cookie') ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${STATE_COOKIE}=`))?.slice(STATE_COOKIE.length + 1);
	const code = url.searchParams.get('code');
	if (!expected || !code || url.searchParams.get('state') !== expected) return fail(400, 'state_mismatch');
	let gh: number | undefined;
	try {
		const tok = (await (await fetch('https://github.com/login/oauth/access_token', { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify({ client_id: env.ADMIN_GITHUB_CLIENT_ID, client_secret: env.ADMIN_GITHUB_CLIENT_SECRET, code, redirect_uri: `${adminOrigin(request, env)}/api/admin/callback` }) })).json()) as { access_token?: string };
		if (!tok.access_token) return fail(400, 'token_failed');
		gh = ((await (await fetch('https://api.github.com/user', { headers: { authorization: `Bearer ${tok.access_token}`, 'user-agent': 'parking', accept: 'application/vnd.github+json' } })).json()) as { id?: number }).id;
	} catch {
		return fail(502, 'github_unreachable');
	}
	if (!gh || !parseAdmins(env.ADMIN_GITHUB_IDS).has(gh)) return fail(403, 'not_admin');
	const headers = new Headers({ location: '/admin', 'cache-control': 'no-store' });
	headers.append('set-cookie', `${SESSION_COOKIE}=${await signSession(gh, env.SESSION_SECRET!)}; Path=/; Max-Age=${SESSION_SECONDS}; HttpOnly; Secure; SameSite=Lax`);
	headers.append('set-cookie', `${STATE_COOKIE}=; Path=/api/admin/callback; Max-Age=0; HttpOnly; Secure; SameSite=Lax`);
	return new Response(null, { status: 302, headers });
};
