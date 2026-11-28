// GET /api/auth/login?provider=github|google&return=/fr/place/xxx  → 跳转到服务商授权页（带一次性 state，存 HttpOnly Cookie）
import { enabled, notFound, json, randomToken, setCookie, safeReturn, originOf, PROVIDERS, type AuthEnv, type Provider } from '../../_lib/auth';

export const onRequestGet = async ({ request, env }: { request: Request; env: AuthEnv }) => {
	if (!enabled(env, 'reviews')) return notFound();
	const url = new URL(request.url);
	const provider = url.searchParams.get('provider') as Provider;
	const cfg = PROVIDERS[provider];
	const clientId = cfg && (env as unknown as Record<string, string | undefined>)[cfg.id];
	if (!cfg || !clientId) return json({ error: 'provider_not_configured' }, 503);
	const state = randomToken(16);
	const ret = safeReturn(url.searchParams.get('return'));
	const to = new URL(cfg.auth);
	to.search = new URLSearchParams({ client_id: clientId, redirect_uri: `${originOf(request, env)}/api/auth/callback`, scope: cfg.scope, state, ...(provider === 'google' ? { response_type: 'code' } : {}) }).toString();
	return new Response(null, { status: 302, headers: { location: to.toString(), 'set-cookie': setCookie('oauth_state', `${state}|${provider}|${encodeURIComponent(ret)}`, 600), 'cache-control': 'no-store' } });
};
