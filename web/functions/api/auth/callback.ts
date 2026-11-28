// GET /api/auth/callback?code=&state=  → 校验 state，换取令牌，读取用户（只存服务商 id 与显示名，不存邮箱），建立会话
import { enabled, notFound, json, readCookie, setCookie, createSession, safeReturn, originOf, PROVIDERS, type AuthEnv, type Provider } from '../../_lib/auth';

const first = (s: string | undefined | null) => (s ?? '').trim().split(/\s+/)[0].slice(0, 40);

export const onRequestGet = async ({ request, env }: { request: Request; env: AuthEnv }) => {
	if (!enabled(env, 'reviews')) return notFound();
	const url = new URL(request.url);
	const [state, provider, ret] = (readCookie(request, 'oauth_state') ?? '').split('|');
	const code = url.searchParams.get('code');
	const cfg = PROVIDERS[provider as Provider];
	const e = env as unknown as Record<string, string | undefined>;
	if (!cfg || !state || !code || url.searchParams.get('state') !== state) return json({ error: 'bad_state' }, 400);
	const clientId = e[cfg.id], secret = e[cfg.secret];
	if (!clientId || !secret) return json({ error: 'provider_not_configured' }, 503);
	const redirect_uri = `${originOf(request, env)}/api/auth/callback`;
	let id: string, name: string;
	try {
		if (provider === 'github') {
			const tok = (await (await fetch('https://github.com/login/oauth/access_token', { method: 'POST', headers: { accept: 'application/json', 'content-type': 'application/json' }, body: JSON.stringify({ client_id: clientId, client_secret: secret, code, redirect_uri }) })).json()) as { access_token?: string };
			if (!tok.access_token) return json({ error: 'token_failed' }, 400);
			const u = (await (await fetch('https://api.github.com/user', { headers: { authorization: `Bearer ${tok.access_token}`, 'user-agent': 'parkimo', accept: 'application/vnd.github+json' } })).json()) as { id?: number; login?: string; name?: string };
			if (!u.id) return json({ error: 'profile_failed' }, 400);
			id = `github:${u.id}`; name = first(u.login ?? u.name) || 'user';
		} else {
			const tok = (await (await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ code, client_id: clientId, client_secret: secret, redirect_uri, grant_type: 'authorization_code' }) })).json()) as { access_token?: string };
			if (!tok.access_token) return json({ error: 'token_failed' }, 400);
			const u = (await (await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${tok.access_token}` } })).json()) as { sub?: string; given_name?: string; name?: string };
			if (!u.sub) return json({ error: 'profile_failed' }, 400);
			id = `google:${u.sub}`; name = first(u.given_name ?? u.name) || 'user';
		}
	} catch {
		return json({ error: 'provider_error' }, 502);
	}
	await env.DB.prepare('INSERT INTO users (id, name) VALUES (?, ?) ON CONFLICT(id) DO UPDATE SET name = excluded.name').bind(id, name).run();
	const token = await createSession(env, id);
	const headers = new Headers({ location: safeReturn(decodeURIComponent(ret ?? '')), 'cache-control': 'no-store' });
	headers.append('set-cookie', setCookie('session', token, 30 * 86400));
	headers.append('set-cookie', setCookie('oauth_state', '', 0));
	return new Response(null, { status: 302, headers });
};
