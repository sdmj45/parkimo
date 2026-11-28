// 登录与会话：OAuth（GitHub / Google）+ 服务端会话。会话令牌只以 SHA-256 形式存库；Cookie 为 HttpOnly + Secure + SameSite=Lax。
export interface D1Stmt { bind(...v: unknown[]): D1Stmt; run(): Promise<unknown>; all(): Promise<{ results: unknown[] }>; first(): Promise<unknown> }
export interface AuthEnv {
	DB: { prepare(sql: string): D1Stmt };
	FEATURES?: string; SITE_URL?: string;
	PHOTOS?: R2;
	GITHUB_CLIENT_ID?: string; GITHUB_CLIENT_SECRET?: string; GOOGLE_CLIENT_ID?: string; GOOGLE_CLIENT_SECRET?: string;
}
export interface R2 {
	put(key: string, value: ArrayBuffer, opts?: { httpMetadata?: { contentType?: string } }): Promise<unknown>;
	get(key: string): Promise<{ body: ReadableStream; httpMetadata?: { contentType?: string } } | null>;
	delete(key: string): Promise<void>;
}
export const enabled = (env: { FEATURES?: string }, f: string) => (env.FEATURES ?? '').split(',').map((s) => s.trim()).includes(f);
/** 登录相关接口：评价或照片任一功能开启即可用 */
export const authEnabled = (env: { FEATURES?: string }) => enabled(env, 'reviews') || enabled(env, 'photos');
export const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
	new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });
export const notFound = () => json({ error: 'not_found' }, 404);

const enc = new TextEncoder();
export async function sha256(s: string): Promise<string> {
	return [...new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(s)))].map((x) => x.toString(16).padStart(2, '0')).join('');
}
export function randomToken(bytes = 32): string {
	return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
export function readCookie(request: Request, name: string): string | null {
	for (const part of (request.headers.get('cookie') ?? '').split(';')) {
		const [k, ...v] = part.trim().split('=');
		if (k === name) return v.join('=');
	}
	return null;
}
export const setCookie = (name: string, value: string, maxAge: number) => `${name}=${value}; Path=/; Max-Age=${maxAge}; HttpOnly; Secure; SameSite=Lax`;
export const SESSION_DAYS = 30;

export type User = { id: string; name: string };
export async function currentUser(request: Request, env: AuthEnv, now = Date.now()): Promise<User | null> {
	const t = readCookie(request, 'session');
	if (!t) return null;
	const row = (await env.DB.prepare('SELECT u.id AS id, u.name AS name FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?').bind(await sha256(t), Math.floor(now / 1000)).first()) as User | null;
	return row ?? null;
}
export async function createSession(env: AuthEnv, userId: string, now = Date.now()): Promise<string> {
	const token = randomToken();
	await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(await sha256(token), userId, Math.floor(now / 1000) + SESSION_DAYS * 86400).run();
	return token;
}
/** 跨站防护：写操作必须带与本站同源的 Origin */
export const sameOrigin = (request: Request) => {
	const o = request.headers.get('origin');
	try { return !!o && new URL(o).host === new URL(request.url).host; } catch { return false; }
};
/** 登录后只允许回到本站的详情页，其余一律回首页 */
export const safeReturn = (p: string | null) => (p && /^\/(fr|en|zh)\/place\/[\w.-]{1,100}$/.test(p) ? p : '/');
export const originOf = (request: Request, env: AuthEnv) => (env.SITE_URL ? env.SITE_URL.replace(/\/$/, '') : new URL(request.url).origin);

export const PROVIDERS = {
	github: { auth: 'https://github.com/login/oauth/authorize', scope: 'read:user', id: 'GITHUB_CLIENT_ID', secret: 'GITHUB_CLIENT_SECRET' },
	google: { auth: 'https://accounts.google.com/o/oauth2/v2/auth', scope: 'openid profile', id: 'GOOGLE_CLIENT_ID', secret: 'GOOGLE_CLIENT_SECRET' }
} as const;
export type Provider = keyof typeof PROVIDERS;
