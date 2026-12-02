// 管理后台鉴权：要求请求经过 Cloudflare Access，并校验其签发的 JWT（RS256）。
// 环境变量：ACCESS_TEAM_DOMAIN（如 xxx.cloudflareaccess.com）、ACCESS_AUD（应用 AUD 标签）、ADMIN_EMAILS（逗号分隔，最多 2 个）。
// 任一项未配置一律拒绝（503），不信任可伪造的 Cf-Access-Authenticated-User-Email 头。
export interface AdminEnv {
	DB: {
		prepare(sql: string): { bind(...v: unknown[]): { run(): Promise<unknown>; all(): Promise<{ results: unknown[] }> }; all(): Promise<{ results: unknown[] }> };
	};
	ACCESS_TEAM_DOMAIN?: string;
	ACCESS_AUD?: string;
	ADMIN_EMAILS?: string;
	FEATURES?: string;
	/** 私有库 parking-rules（路边规则）；未绑定时路段管理返回 503 */
	RULES?: AdminEnv['DB'];
}

const b64 = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const text = (s: string) => JSON.parse(new TextDecoder().decode(b64(s)));
const deny = (status: number, error: string) =>
	new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json' } });

export async function verifyAccess(request: Request, env: AdminEnv, now = Date.now()): Promise<{ email: string } | { status: number; error: string }> {
	if (!env.ACCESS_TEAM_DOMAIN || !env.ACCESS_AUD || !env.ADMIN_EMAILS) return { status: 503, error: 'not_configured' };
	const token = request.headers.get('Cf-Access-Jwt-Assertion');
	if (!token) return { status: 401, error: 'no_token' };
	const [h, p, sig] = token.split('.');
	if (!h || !p || !sig) return { status: 401, error: 'bad_token' };
	try {
		const header = text(h);
		const payload = text(p);
		if (header.alg !== 'RS256') return { status: 401, error: 'bad_alg' };
		const certs = (await (await fetch(`https://${env.ACCESS_TEAM_DOMAIN}/cdn-cgi/access/certs`)).json()) as { keys: (JsonWebKey & { kid: string })[] };
		const jwk = certs.keys.find((k) => k.kid === header.kid);
		if (!jwk) return { status: 401, error: 'unknown_key' };
		const key = await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
		const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, b64(sig), new TextEncoder().encode(`${h}.${p}`));
		if (!ok) return { status: 401, error: 'bad_signature' };
		const aud = Array.isArray(payload.aud) ? payload.aud : [payload.aud];
		if (!aud.includes(env.ACCESS_AUD)) return { status: 403, error: 'bad_aud' };
		if (payload.iss !== `https://${env.ACCESS_TEAM_DOMAIN}`) return { status: 403, error: 'bad_iss' };
		if (!payload.exp || payload.exp * 1000 < now) return { status: 401, error: 'expired' };
		const admins = env.ADMIN_EMAILS.split(',').map((e) => e.trim().toLowerCase()).filter(Boolean).slice(0, 2);
		const email = String(payload.email ?? '').toLowerCase();
		if (!admins.includes(email)) return { status: 403, error: 'not_admin' };
		return { email };
	} catch {
		return { status: 401, error: 'bad_token' };
	}
}

export const onRequest = async (ctx: { request: Request; env: AdminEnv; data: Record<string, unknown>; next: () => Promise<Response> }) => {
	const r = await verifyAccess(ctx.request, ctx.env);
	if ('error' in r) return deny(r.status, r.error);
	ctx.data.admin = r.email; // 审计日志用
	return ctx.next();
};
