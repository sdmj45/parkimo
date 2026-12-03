// 端到端：真实 D1（Miniflare 内存库）+ 真实迁移 SQL + 真实处理函数；GitHub 请求用 fetch 桩拦截。
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import { Miniflare } from 'miniflare';
import { readFileSync } from 'node:fs';
import { onRequestGet, onRequestPost } from './feedback';
import { onRequestPost as submit } from '../feedback';

let mf: Miniflare, DB: any, RULES: any;
const calls: { url: string; body: any }[] = [];
const post = (env: any, body: unknown) => onRequestPost({ request: new Request('https://x/api/admin/feedback', { method: 'POST', body: JSON.stringify(body) }), env } as any);

beforeAll(async () => {
	mf = new Miniflare({ modules: true, script: 'export default{fetch(){return new Response("ok")}}', d1Databases: ['DB', 'RULES'] });
	DB = await mf.getD1Database('DB'); RULES = await mf.getD1Database('RULES');
	for (const f of ['0001_feedback.sql', '0004_autoconfirm.sql', '0005_feedback_location.sql']) {
		const sql = readFileSync(new URL(`../../../migrations/${f}`, import.meta.url), 'utf8').replace(/--.*$/gm, '');
		for (const stmt of sql.split(';').map((s) => s.trim()).filter(Boolean)) await DB.prepare(stmt).run();
	}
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

describe('自动确认（本地 D1）', () => {
	const send = (ip: string, value: string, place = 'auto1') => submit({ request: new Request('https://x/api/feedback', { method: 'POST', headers: { 'CF-Connecting-IP': ip }, body: JSON.stringify({ place_id: place, kind: 'wrong_info', message: '这里其实免费', field: 'fee', value, token: 't' }) }), env: { DB, TURNSTILE_SECRET: 's', GITHUB_TOKEN: 'tok', GITHUB_REPO: 'o/r' } } as any).then((r) => r.json()) as Promise<any>;
	const overrides = async () => (await DB.prepare("SELECT * FROM place_overrides WHERE place_id = 'auto1'").all()).results;
	it('2 名不够；同一 IP 重复不算；第 3 名独立用户一致 → 自动采纳并触发一次部署', async () => {
		expect((await send('1.1.1.1', 'free')).auto).toBe(false);
		expect((await send('1.1.1.1', 'free')).auto).toBe(false);
		expect((await send('2.2.2.2', 'free')).auto).toBe(false);
		expect(await overrides()).toHaveLength(0);
		const before = calls.length;
		expect((await send('3.3.3.3', 'free')).auto).toBe(true);
		expect(await overrides()).toMatchObject([{ field: 'fee', value: 'free', source: 'auto' }]);
		expect(calls.length).toBe(before + 1); // 自动采纳 → 节流部署
		expect(calls.at(-1)?.body).toMatchObject({ event_type: 'data-changed' });
		expect((await DB.prepare("SELECT value FROM admin_state WHERE key='last_published'").first())?.value).toBeTruthy();
		expect((await DB.prepare("SELECT COUNT(*) n FROM feedback WHERE place_id='auto1' AND auto=1").all()).results[0].n).toBe(4);
	});
	it('有冲突值 → 不自动采纳，留在人工队列', async () => {
		for (const [ip, v] of [['4.1.1.1', 'free'], ['4.4.4.4', 'paid'], ['4.2.2.2', 'free'], ['4.3.3.3', 'free']] as const) await send(ip, v, 'auto2');
		expect((await DB.prepare("SELECT COUNT(*) n FROM place_overrides WHERE place_id='auto2'").all()).results[0].n).toBe(0);
		expect((await DB.prepare("SELECT COUNT(*) n FROM feedback WHERE place_id='auto2' AND status='new'").all()).results[0].n).toBe(4);
	});
	it('非法结构化值 → 400', async () => {
		const r = await submit({ request: new Request('https://x/api/feedback', { method: 'POST', body: JSON.stringify({ place_id: 'p', kind: 'other', message: 'hello', field: 'fee', value: 'cheap', token: 't' }) }), env: { DB, TURNSTILE_SECRET: 's' } } as any);
		expect(r.status).toBe(400);
	});
});


describe('街段反馈（本地 D1：DB + RULES）', () => {
	const STREET = 'pl-139-0';
	const body = (ip: string, extra: object = {}, place = STREET) => submit({ request: new Request('https://x/api/feedback', { method: 'POST', headers: { 'CF-Connecting-IP': ip }, body: JSON.stringify({ place_id: place, kind: 'wrong_info', token: 't', lat: 48.8, lon: 2.2, ...extra }) }), env: { DB, RULES, TURNSTILE_SECRET: 's' } } as any);
	const ov = async (fid = STREET) => { try { return (await RULES.prepare('SELECT fid, fee, status, updated_by FROM street_feature_overrides WHERE fid = ?').bind(fid).all()).results; } catch { return []; } }; // 表在第一次写入时自动创建
	const audit = async () => (await RULES.prepare('SELECT admin, action FROM admin_audit WHERE target = ?').bind(STREET).all()).results;

	it('说明选填：只选收费情况即可提交；既没说明也没建议 → 400；带位置入库', async () => {
		expect((await body('9.0.0.1', { field: 'fee', value: 'free' })).status).toBe(200);
		expect((await body('9.0.0.2', {})).status).toBe(400);
		expect((await body('9.0.0.3', { message: 'ab' })).status).toBe(400);
		const row = await DB.prepare("SELECT message, lat, lon FROM feedback WHERE place_id = ?").bind(STREET).first();
		expect(row).toMatchObject({ message: '', lat: 48.8, lon: 2.2 });
	});
	it('3 名独立用户一致 → 自动写覆盖层（未配置令牌时不部署）', async () => {
		const before = calls.length;
		expect((await (await body('9.0.0.4', { field: 'fee', value: 'free' })).json() as any).auto).toBe(false);
		expect(await ov()).toHaveLength(0);
		expect((await (await body('9.0.0.5', { field: 'fee', value: 'free' })).json() as any).auto).toBe(true);
		expect(await ov()).toEqual([{ fid: STREET, fee: 'free', status: 'verified', updated_by: 'auto' }]);
		expect(await audit()).toEqual([{ admin: 'auto', action: 'feature_edit' }]);
		expect(calls.length).toBe(before);
	});
	it('自动部署节流：10 分钟内只触发一次，过期后再次触发；未配置令牌不占位', async () => {
		const send3 = async (P: string, tag: string, env: object) => { for (const n of [1, 2, 3]) await submit({ request: new Request('https://x/api/feedback', { method: 'POST', headers: { 'CF-Connecting-IP': `5.${tag}.0.${n}` }, body: JSON.stringify({ place_id: P, kind: 'wrong_info', token: 't', lat: 1, lon: 1, field: 'fee', value: 'free' }) }), env: { DB, RULES, TURNSTILE_SECRET: 's', ...env } } as any); };
		const dep = { GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r' };
		await DB.prepare("DELETE FROM admin_state WHERE key='auto_deploy_at'").run();
		let n = calls.length;
		await send3('st-way-t0', '10', {}); // 未配置：不部署、不占位
		expect(calls.length).toBe(n);
		expect(await DB.prepare("SELECT 1 x FROM admin_state WHERE key='auto_deploy_at'").first()).toBeNull();
		await send3('st-way-t1', '11', dep);
		expect(calls.length).toBe(n + 1);
		await send3('st-way-t2', '12', dep); // 10 分钟内 → 节流
		expect(calls.length).toBe(n + 1);
		expect(await ov('st-way-t2')).toHaveLength(1); // 仍已采纳，留在未发布条数
		await DB.prepare("UPDATE admin_state SET value = datetime('now','-11 minutes') WHERE key='auto_deploy_at'").run();
		await send3('st-way-t3', '13', dep);
		expect(calls.length).toBe(n + 2);
	});
	it('有冲突 → 不自动采纳；管理员已处理（非 new）的不再计票', async () => {
		const P = 'st-way-777';
		for (const [ip, v] of [['8.0.0.1', 'free'], ['8.0.0.2', 'paid'], ['8.0.0.3', 'free'], ['8.0.0.4', 'free']] as const) await body(ip, { field: 'fee', value: v }, P);
		expect(await ov(P)).toHaveLength(0);
	});
	it('「有条件」不自动写覆盖层（只认明确的免费/收费）', async () => {
		const P = 'st-way-888';
		for (const ip of ['7.0.0.1', '7.0.0.2', '7.0.0.3']) await body(ip, { field: 'fee', value: 'conditional' }, P);
		expect(await ov(P)).toHaveLength(0);
	});
	it('后台采纳街段反馈 → 写覆盖层、不走改 places 的 PR；没有私有库 → 503 且状态不变', async () => {
		const P = 'st-way-999';
		await body('6.0.0.1', { field: 'fee', value: 'paid', lat: 48.9, lon: 2.3 }, P);
		const id = (await DB.prepare("SELECT id FROM feedback WHERE place_id = ?").bind(P).first()).id;
		const list = await (await onRequestGet({ request: new Request('https://x/api/admin/feedback?status=new'), env: { DB } } as any)).json() as any;
		expect(list.items.find((i: any) => i.id === id)).toMatchObject({ place_id: P, lat: 48.9, lon: 2.3 });
		expect((await post({ DB, GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r' }, { id, status: 'accepted' })).status).toBe(503);
		expect((await DB.prepare('SELECT status FROM feedback WHERE id = ?').bind(id).first()).status).toBe('new');
		const before = calls.length;
		const r = await onRequestPost({ request: new Request('https://x/api/admin/feedback', { method: 'POST', body: JSON.stringify({ id, status: 'accepted' }) }), env: { DB, RULES, GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r' }, data: { admin: 'admin-1' } } as any);
		expect(await r.json()).toEqual({ ok: true, github: 'skipped', applied: 'street' });
		expect(await ov(P)).toEqual([{ fid: P, fee: 'paid', status: 'verified', updated_by: 'admin-1' }]);
		expect(calls.length).toBe(before); // 不触发 PR / 部署
	});
});
