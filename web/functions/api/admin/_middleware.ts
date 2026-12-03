// 管理后台鉴权（照 WC Near 的方式）：GitHub OAuth 登录 + 自签 HMAC 无状态会话 Cookie（12 小时）。
// Secret：ADMIN_GITHUB_CLIENT_ID、ADMIN_GITHUB_CLIENT_SECRET、SESSION_SECRET、ADMIN_GITHUB_IDS（`<GitHub 数字id>:<内部id>`，逗号分隔，最多取前 2 个）。
// 任一项未配置一律 503；每次请求都重新核对白名单，移出名单即失效。
export interface AdminEnv {
	DB: {
		prepare(sql: string): { bind(...v: unknown[]): { run(): Promise<unknown>; all(): Promise<{ results: unknown[] }> }; all(): Promise<{ results: unknown[] }> };
	};
	ADMIN_GITHUB_CLIENT_ID?: string;
	ADMIN_GITHUB_CLIENT_SECRET?: string;
	SESSION_SECRET?: string;
	ADMIN_GITHUB_IDS?: string;
	SITE_URL?: string;
	FEATURES?: string;
	/** 私有库 parking-rules（路边规则）；未绑定时路段管理返回 503 */
	RULES?: AdminEnv['DB'];
}

export const SESSION_COOKIE = 'admin_session';
export const SESSION_SECONDS = 12 * 60 * 60;
const enc = new TextEncoder();
const b64u = (b: ArrayBuffer | Uint8Array) => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const unb64u = (s: string) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));
const hmacKey = (secret: string, usage: KeyUsage[]) => crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, usage);
const deny = (status: number, error: string) =>
	new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

/** 解析白名单；格式有误整体失效（返回空） */
export function parseAdmins(raw?: string): Map<number, string> {
	const m = new Map<number, string>();
	for (const pair of (raw ?? '').split(',').map((x) => x.trim()).filter(Boolean).slice(0, 2)) {
		const [id, internal] = pair.split(':');
		if (!/^\d+$/.test(id ?? '') || !internal?.trim()) return new Map();
		m.set(Number(id), internal.trim());
	}
	return m;
}
export const configured = (env: AdminEnv) => !!(env.ADMIN_GITHUB_CLIENT_ID && env.ADMIN_GITHUB_CLIENT_SECRET && env.SESSION_SECRET && parseAdmins(env.ADMIN_GITHUB_IDS).size);

export async function signSession(gh: number, secret: string, now = Date.now()): Promise<string> {
	const p = b64u(enc.encode(JSON.stringify({ gh, exp: Math.floor(now / 1000) + SESSION_SECONDS })));
	return `${p}.${b64u(await crypto.subtle.sign('HMAC', await hmacKey(secret, ['sign']), enc.encode(p)))}`;
}

export async function verifyAccess(request: Request, env: AdminEnv, now = Date.now()): Promise<{ admin: string } | { status: number; error: string }> {
	if (!configured(env)) return { status: 503, error: 'admin_not_configured' };
	const raw = (request.headers.get('cookie') ?? '').split(';').map((c) => c.trim()).find((c) => c.startsWith(`${SESSION_COOKIE}=`));
	if (!raw) return { status: 401, error: 'no_session' };
	const [p, sig] = raw.slice(SESSION_COOKIE.length + 1).split('.');
	if (!p || !sig) return { status: 401, error: 'bad_session' };
	try {
		const ok = await crypto.subtle.verify('HMAC', await hmacKey(env.SESSION_SECRET!, ['verify']), unb64u(sig), enc.encode(p));
		if (!ok) return { status: 401, error: 'bad_session' };
		const payload = JSON.parse(new TextDecoder().decode(unb64u(p))) as { gh?: number; exp?: number };
		if (!payload.exp || payload.exp * 1000 < now) return { status: 401, error: 'expired' };
		const admin = parseAdmins(env.ADMIN_GITHUB_IDS).get(Number(payload.gh));
		if (!admin) return { status: 403, error: 'not_admin' };
		return { admin };
	} catch {
		return { status: 401, error: 'bad_session' };
	}
}

const PUBLIC = new Set(['/api/admin/login', '/api/admin/callback', '/api/admin/logout']);

export const onRequest = async (ctx: { request: Request; env: AdminEnv; data: Record<string, unknown>; next: () => Promise<Response> }) => {
	const url = new URL(ctx.request.url);
	if (PUBLIC.has(url.pathname)) return ctx.next();
	const r = await verifyAccess(ctx.request, ctx.env);
	if ('error' in r) return deny(r.status, r.error);
	// 跨站防护：写操作必须带同源 Origin
	if (!['GET', 'HEAD'].includes(ctx.request.method)) {
		const o = ctx.request.headers.get('origin');
		let same = false;
		try { same = !!o && new URL(o).host === url.host; } catch { /* 忽略 */ }
		if (!same) return deny(403, 'bad_origin');
	}
	ctx.data.admin = r.admin; // 审计日志用（内部 id，如 admin-1）
	return ctx.next();
};
