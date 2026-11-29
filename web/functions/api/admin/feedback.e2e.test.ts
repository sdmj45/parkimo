// 端到端：真实 D1（Miniflare 内存库）+ 真实迁移 SQL + 真实处理函数；GitHub 请求用 fetch 桩拦截。
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Miniflare } from 'miniflare';
import { readFileSync } from 'node:fs';
import { onRequestGet, onRequestPost } from './feedback';
import { onRequestPost as submit } from '../feedback';

let mf: Miniflare, DB: any;
const calls: { url: string; body: any }[] = [];
const post = (env: any, body: unknown) => onRequestPost({ request: new Request('https://x/api/admin/feedback', { method: 'POST', body: JSON.stringify(body) }), env } as any);

beforeAll(async () => {
	mf = new Miniflare({ modules: true, script: 'export default{fetch(){return new Response("ok")}}', d1Databases: ['DB'] });
	DB = await mf.getD1Database('DB');
	const sql = readFileSync(new URL('../../../migrations/0001_feedback.sql', import.meta.url), 'utf8').replace(/--.*$/gm, '');
	for (const stmt of sql.split(';').map((s) => s.trim()).filter(Boolean)) await DB.prepare(stmt).run();
	vi.stubGlobal('fetch', async (url: string, init: any) => {
		if (String(url).includes('challenges.cloudflare.com')) return new Response(JSON.stringify({ success: true }));
		calls.push({ url: String(url), body: JSON.parse(init.body) });
		return new Response(null, { status: 204 });
	});
});
afterAll(async () => { await mf.dispose(); vi.unstubAllGlobals(); });

describe('纠错闭环（本地 D1）', () => {
	it('提交 → 列表 → 批准触发 dispatch → 重复批准不再触发', async () => {
		const r = await submit({ request: new Request('https://x/api/feedback', { method: 'POST', body: JSON.stringify({ place_id: 'p1', kind: 'wrong_info', message: '营业时间应为 07h / 23h', token: 't' }) }), env: { DB, TURNSTILE_SECRET: 's' } } as any);
		expect(r.status).toBe(200);
		const list = await (await onRequestGet({ request: new Request('https://x/api/admin/feedback?status=new'), env: { DB } } as any)).json() as any;
		expect(list.items).toHaveLength(1);
		const id = list.items[0].id;
		const env = { DB, GITHUB_TOKEN: 'tok', GITHUB_REPO: 'o/r' };
		const a = await (await post(env, { id, status: 'accepted', patch: { hours: '07h / 23h', lat: 1, fee: 'bogus' } })).json() as any;
		expect(a).toEqual({ ok: true, github: 'sent' });
		expect(calls).toHaveLength(1);
		expect(calls[0].url).toBe('https://api.github.com/repos/o/r/dispatches');
		expect(calls[0].body.client_payload).toMatchObject({ id, place_id: 'p1', patch: { hours: '07h / 23h' } });
		expect(calls[0].body.client_payload.patch).not.toHaveProperty('lat');
		expect(calls[0].body.client_payload.patch).not.toHaveProperty('fee');
		const again = await (await post(env, { id, status: 'accepted' })).json() as any;
		expect(again.github).toBe('skipped');
		expect(calls).toHaveLength(1);
	});
	it('未配置 GitHub 时只改状态', async () => {
		await DB.prepare("INSERT INTO feedback (place_id, kind, message) VALUES ('p2','other','hello world')").run();
		const id = (await DB.prepare("SELECT id FROM feedback WHERE place_id='p2'").first()).id;
		expect(await (await post({ DB }, { id, status: 'accepted' })).json()).toEqual({ ok: true, github: 'not_configured' });
	});
	it('拒绝不触发，不存在的 id 返回 404', async () => {
		const before = calls.length;
		await DB.prepare("INSERT INTO feedback (place_id, kind, message) VALUES ('p3','other','nope nope')").run();
		const id = (await DB.prepare("SELECT id FROM feedback WHERE place_id='p3'").first()).id;
		expect(((await (await post({ DB, GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r' }, { id, status: 'rejected' })).json()) as any).github).toBe('skipped');
		expect(calls.length).toBe(before);
		expect((await post({ DB }, { id: 9999, status: 'accepted' })).status).toBe(404);
	});
	it('dispatch 失败时还原状态，可重试', async () => {
		await DB.prepare("INSERT INTO feedback (place_id, kind, message) VALUES ('p4','other','retry me')").run();
		const id = (await DB.prepare("SELECT id FROM feedback WHERE place_id='p4'").first()).id;
		const env = { DB, GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r' };
		const orig = globalThis.fetch;
		vi.stubGlobal('fetch', async () => new Response(null, { status: 500 }));
		expect(((await (await post(env, { id, status: 'accepted' })).json()) as any).github).toBe('failed');
		expect((await DB.prepare('SELECT status FROM feedback WHERE id=?').bind(id).first()).status).toBe('new');
		vi.stubGlobal('fetch', async () => { throw new Error('network'); });
		expect(((await (await post(env, { id, status: 'accepted' })).json()) as any).github).toBe('failed');
		vi.stubGlobal('fetch', orig);
		expect(((await (await post(env, { id, status: 'accepted' })).json()) as any).github).toBe('sent');
	});
});
