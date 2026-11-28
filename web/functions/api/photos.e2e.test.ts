// 端到端：真实 D1 + 真实 R2（Miniflare 内存）+ 真实处理函数
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { Miniflare } from 'miniflare';
import { readFileSync } from 'node:fs';
import { createSession } from '../_lib/auth';
import { onRequestGet as list, onRequestPost as upload } from './photos';
import { onRequestGet as file } from './photos/file';
import { onRequestGet as adminList, onRequestPost as adminSet } from './admin/photos';

let mf: Miniflare, DB: any, PHOTOS: any, session = '';
const H = 'https://site.test';
const env = (extra: object = {}) => ({ DB, PHOTOS, FEATURES: 'photos', ...extra });
const call = (fn: any, url: string, init: RequestInit = {}, e: any = env()) => fn({ request: new Request(url, init), env: e });
const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46, 0x49, 0x46, 0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const form = (place: string, bytes: Uint8Array, name = 'a.jpg', type = 'image/jpeg') => { const f = new FormData(); f.set('place_id', place); f.set('file', new File([bytes], name, { type })); return f; };
const up = (body: FormData, headers: Record<string, string> = { origin: H, cookie: session }) => call(upload, `${H}/api/photos`, { method: 'POST', body, headers });

beforeAll(async () => {
	mf = new Miniflare({ modules: true, script: 'export default{fetch(){return new Response("ok")}}', d1Databases: ['DB'], r2Buckets: ['PHOTOS'] });
	DB = await mf.getD1Database('DB'); PHOTOS = await mf.getR2Bucket('PHOTOS');
	for (const f of ['0001_feedback.sql', '0002_reviews.sql', '0003_photos.sql']) {
		const sql = readFileSync(new URL('../../migrations/' + f, import.meta.url), 'utf8').replace(/--.*$/gm, '');
		for (const s of sql.split(';').map((x) => x.trim()).filter(Boolean)) await DB.prepare(s).run();
	}
	await DB.prepare("INSERT INTO users (id, name) VALUES ('github:1', 'bob')").run();
	session = 'session=' + (await createSession(env() as any, 'github:1'));
});
afterAll(async () => { await mf.dispose(); });

describe('照片上传与审核（本地 D1 + R2）', () => {
	it('功能关闭时 404；未配置 R2 时 503', async () => {
		expect((await call(list, `${H}/api/photos?place_id=p1`, {}, { DB })).status).toBe(404);
		expect((await call(upload, `${H}/api/photos`, { method: 'POST' }, { DB, FEATURES: 'photos' })).status).toBe(503);
	});
	it('需要登录和同源', async () => {
		expect((await up(form('p1', JPEG), { origin: H })).status).toBe(401);
		expect((await up(form('p1', JPEG), { cookie: session })).status).toBe(403);
	});
	it('按文件头判断类型：伪装成图片的文本被拒；超过 3 MB 被拒', async () => {
		const withExif = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 8, 0x45, 0x78, 0x69, 0x66, 0, 0, 0xff, 0xd9]);
		expect((await up(form('p1', withExif))).status).toBe(422);
		expect((await up(form('p1', new TextEncoder().encode('<script>alert(1)</script>'), 'x.jpg', 'image/jpeg'))).status).toBe(415);
		expect((await up(form('p1', new Uint8Array(3 * 1024 * 1024 + 1).fill(0xff)))).status).toBe(413);
		expect((await up(form('p1', new Uint8Array(0)))).status).toBe(413);
	});
	let id = '';
	it('合法上传进入待审核，公开列表和文件地址都看不到', async () => {
		expect(await (await up(form('p1', JPEG))).json()).toEqual({ ok: true, status: 'pending' });
		id = (await DB.prepare('SELECT id FROM photos').first()).id;
		expect(((await (await call(list, `${H}/api/photos?place_id=p1`)).json()) as any).items).toEqual([]);
		expect((await call(file, `${H}/api/photos/file?id=${id}`)).status).toBe(404);
	});
	it('管理员可预览待审核图片；通过后公开可见，且带安全响应头', async () => {
		const prev = await call(adminList, `${H}/api/admin/photos?file=${id}`);
		expect(prev.status).toBe(200); expect(prev.headers.get('cache-control')).toMatch(/no-store/);
		expect(((await (await call(adminList, `${H}/api/admin/photos?status=pending`)).json()) as any).items).toHaveLength(1);
		await call(adminSet, `${H}/api/admin/photos`, { method: 'POST', body: JSON.stringify({ id, status: 'approved' }) });
		expect(((await (await call(list, `${H}/api/photos?place_id=p1`)).json()) as any).items).toEqual([{ id, ext: 'jpg' }]);
		const pub = await call(file, `${H}/api/photos/file?id=${id}`);
		expect(pub.status).toBe(200);
		expect(pub.headers.get('content-type')).toBe('image/jpeg');
		expect(pub.headers.get('x-content-type-options')).toBe('nosniff');
		expect(new Uint8Array(await pub.arrayBuffer())).toEqual(JPEG);
	});
	it('拒绝会删除 R2 文件，且不可再恢复；非法 id 被拒', async () => {
		await up(form('p2', JPEG));
		const id2 = (await DB.prepare("SELECT id FROM photos WHERE place_id = 'p2'").first()).id;
		await call(adminSet, `${H}/api/admin/photos`, { method: 'POST', body: JSON.stringify({ id: id2, status: 'rejected' }) });
		expect(await PHOTOS.get(`${id2}.jpg`)).toBeNull();
		expect((await call(adminSet, `${H}/api/admin/photos`, { method: 'POST', body: JSON.stringify({ id: id2, status: 'approved' }) })).status).toBe(409);
		expect((await call(file, `${H}/api/photos/file?id=../../etc/passwd`)).status).toBe(404);
	});
	it('每日上限 5 张', async () => {
		for (let i = 0; i < 6; i++) await up(form('p3', JPEG));
		expect((await DB.prepare('SELECT COUNT(*) AS n FROM photos').first()).n).toBeLessThanOrEqual(5);
	});
});
