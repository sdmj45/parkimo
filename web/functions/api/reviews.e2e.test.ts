// 端到端：真实 D1（Miniflare）+ 真实迁移 SQL + 真实处理函数；OAuth 服务商请求用 fetch 桩。
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Miniflare } from 'miniflare';
import { readFileSync } from 'node:fs';
import { onRequestGet as login } from './auth/login';
import { onRequestGet as callback } from './auth/callback';
import { onRequestGet as me } from './auth/me';
import { onRequestPost as logout } from './auth/logout';
import { onRequestGet as listReviews, onRequestPost as postReview } from './reviews';
import { onRequestGet as adminList, onRequestPost as adminSet } from './admin/reviews';

let mf: Miniflare, DB: any;
const env = () => ({ DB, FEATURES: 'reviews', SITE_URL: 'https://site.test', GITHUB_CLIENT_ID: 'gid', GITHUB_CLIENT_SECRET: 'gsec' });
const H = 'https://site.test';
const cookieOf = (res: Response, name: string) => (res.headers.getSetCookie().find((c) => c.startsWith(name + '=')) ?? '').split(';')[0];
const call = (fn: any, url: string, init: RequestInit = {}, e: any = env()) => fn({ request: new Request(url, init), env: e });

beforeAll(async () => {
	mf = new Miniflare({ modules: true, script: 'export default{fetch(){return new Response("ok")}}', d1Databases: ['DB'] });
	DB = await mf.getD1Database('DB');
	for (const f of ['0001_feedback.sql', '0002_reviews.sql']) {
		const sql = readFileSync(new URL('../../migrations/' + f, import.meta.url), 'utf8').replace(/--.*$/gm, '');
		for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await DB.prepare(s).run();
	}
	vi.stubGlobal('fetch', async (url: string) => {
		if (url.includes('github.com/login/oauth/access_token')) return new Response(JSON.stringify({ access_token: 'tok' }));
		if (url.includes('api.github.com/user')) return new Response(JSON.stringify({ id: 42, login: 'alice', name: 'Alice Martin' }));
		return new Response('{}', { status: 404 });
	});
});
afterAll(async () => { await mf.dispose(); vi.unstubAllGlobals(); });

describe('登录与评价（本地 D1）', () => {
	let session = '';
	it('功能关闭时所有接口 404', async () => {
		const off = { DB };
		expect((await call(login, `${H}/api/auth/login?provider=github`, {}, off)).status).toBe(404);
		expect((await call(listReviews, `${H}/api/reviews?place_id=p1`, {}, off)).status).toBe(404);
		expect((await call(postReview, `${H}/api/reviews`, { method: 'POST' }, off)).status).toBe(404);
		expect((await call(adminList, `${H}/api/admin/reviews`, {}, off)).status).toBe(404);
	});
	it('未配置的服务商返回 503；已配置则跳转并设置 state Cookie', async () => {
		expect((await call(login, `${H}/api/auth/login?provider=google`)).status).toBe(503);
		const r = await call(login, `${H}/api/auth/login?provider=github&return=/fr/place/p1`);
		expect(r.status).toBe(302);
		const loc = new URL(r.headers.get('location')!);
		expect(loc.origin + loc.pathname).toBe('https://github.com/login/oauth/authorize');
		expect(loc.searchParams.get('redirect_uri')).toBe(`${H}/api/auth/callback`);
		expect(r.headers.get('set-cookie')).toMatch(/HttpOnly; Secure; SameSite=Lax/);
	});
	it('state 不符被拒；正确则建立会话并回到原页面（外站返回地址被忽略）', async () => {
		const r = await call(login, `${H}/api/auth/login?provider=github&return=https://evil.test/x`);
		const state = cookieOf(r, 'oauth_state');
		const sv = new URLSearchParams({ code: 'c', state: 'WRONG' });
		expect((await call(callback, `${H}/api/auth/callback?${sv}`, { headers: { cookie: state } })).status).toBe(400);
		const good = decodeURIComponent(state.split('=')[1]).split('|')[0];
		const ok = await call(callback, `${H}/api/auth/callback?code=c&state=${good}`, { headers: { cookie: state } });
		expect(ok.status).toBe(302);
		expect(ok.headers.get('location')).toBe('/');
		session = cookieOf(ok, 'session');
		expect(session).toMatch(/^session=.{20,}/);
		const row = await DB.prepare("SELECT id, name FROM users").first();
		expect(row).toEqual({ id: 'github:42', name: 'alice' });
		const tokens = await DB.prepare('SELECT token_hash FROM sessions').all();
		expect(tokens.results[0].token_hash).not.toContain(session.split('=')[1]); // 库里是哈希
	});
	it('me 返回登录用户', async () => {
		const j = await (await call(me, `${H}/api/auth/me`, { headers: { cookie: session } })).json() as any;
		expect(j.user).toEqual({ name: 'alice' });
		expect(j.providers).toEqual(['github']);
		expect(((await (await call(me, `${H}/api/auth/me`)).json()) as any).user).toBeNull();
	});
	it('发表评价：需登录、同源、参数合法；进入待审核，公开列表看不到', async () => {
		const post = (body: unknown, headers: Record<string, string> = {}) => call(postReview, `${H}/api/reviews`, { method: 'POST', body: JSON.stringify(body), headers: { origin: H, ...headers } });
		expect((await post({ place_id: 'p1', rating: 5 })).status).toBe(401);
		expect((await call(postReview, `${H}/api/reviews`, { method: 'POST', body: '{}', headers: { cookie: session } })).status).toBe(403); // 无 Origin
		expect((await post({ place_id: 'p1', rating: 9 }, { cookie: session })).status).toBe(400);
		expect((await post({ place_id: 'p1', rating: 4, comment: 'x'.repeat(1001) }, { cookie: session })).status).toBe(400);
		expect(await (await post({ place_id: 'p1', rating: 4, comment: 'Propre et pas cher' }, { cookie: session })).json()).toEqual({ ok: true, status: 'pending' });
		const pub = await (await call(listReviews, `${H}/api/reviews?place_id=p1`)).json() as any;
		expect(pub).toEqual({ count: 0, average: null, items: [] });
	});
	it('管理员审核通过后公开显示，修改评价会重新进入待审核', async () => {
		const list = await (await call(adminList, `${H}/api/admin/reviews?status=pending`)).json() as any;
		expect(list.items).toHaveLength(1);
		await call(adminSet, `${H}/api/admin/reviews`, { method: 'POST', body: JSON.stringify({ id: list.items[0].id, status: 'approved' }) });
		const pub = await (await call(listReviews, `${H}/api/reviews?place_id=p1`)).json() as any;
		expect(pub.count).toBe(1); expect(pub.average).toBe(4); expect(pub.items[0]).toMatchObject({ name: 'alice', comment: 'Propre et pas cher' });
		await call(postReview, `${H}/api/reviews`, { method: 'POST', body: JSON.stringify({ place_id: 'p1', rating: 1, comment: 'edit' }), headers: { origin: H, cookie: session } });
		expect(((await (await call(listReviews, `${H}/api/reviews?place_id=p1`)).json()) as any).count).toBe(0);
	});
	it('每日上限、退出登录后会话失效', async () => {
		for (let i = 0; i < 12; i++) await call(postReview, `${H}/api/reviews`, { method: 'POST', body: JSON.stringify({ place_id: 'q' + i, rating: 3 }), headers: { origin: H, cookie: session } });
		const n = (await DB.prepare('SELECT COUNT(*) AS n FROM reviews').first()).n;
		expect(n).toBeLessThanOrEqual(10);
		expect((await call(logout, `${H}/api/auth/logout`, { method: 'POST', headers: { origin: H, cookie: session } })).status).toBe(200);
		expect(((await (await call(me, `${H}/api/auth/me`, { headers: { cookie: session } })).json()) as any).user).toBeNull();
	});
});
