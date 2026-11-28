// GET  /api/admin/photos?status=pending|approved|rejected   照片列表
// POST /api/admin/photos {id, status}                       审核；拒绝时同时删除 R2 里的文件
// GET  /api/admin/photos?file=<id>                          管理员预览任意状态的图片
import type { AdminEnv } from './_middleware';
import type { R2 } from '../../_lib/auth';
import { TYPES, type Ext } from '../../_lib/image';

type Env = AdminEnv & { PHOTOS?: R2 };
const on = (env: Env) => (env.FEATURES ?? '').split(',').map((s) => s.trim()).includes('photos');
const STATUS = ['pending', 'approved', 'rejected'];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export const onRequestGet = async ({ request, env }: { request: Request; env: Env }) => {
	if (!on(env) || !env.PHOTOS) return json({ error: 'not_found' }, 404);
	const q = new URL(request.url).searchParams;
	const file = q.get('file');
	if (file) {
		if (!/^[0-9a-f-]{36}$/.test(file)) return json({ error: 'invalid' }, 400);
		const row = (await env.DB.prepare('SELECT ext FROM photos WHERE id = ?').bind(file).all()).results[0] as { ext: Ext } | undefined;
		const obj = row && (await env.PHOTOS.get(`${file}.${row.ext}`));
		if (!obj || !row) return json({ error: 'not_found' }, 404);
		return new Response(obj.body, { headers: { 'content-type': TYPES[row.ext], 'x-content-type-options': 'nosniff', 'cache-control': 'private, no-store', 'content-security-policy': "default-src 'none'" } });
	}
	const status = q.get('status') ?? 'pending';
	if (!STATUS.includes(status)) return json({ error: 'invalid' }, 400);
	const r = await env.DB.prepare('SELECT p.id AS id, p.place_id AS place_id, p.bytes AS bytes, p.status AS status, p.created_at AS created_at, u.name AS name FROM photos p JOIN users u ON u.id = p.user_id WHERE p.status = ? ORDER BY p.created_at DESC LIMIT 200').bind(status).all();
	return json({ items: r.results });
};

export const onRequestPost = async ({ request, env }: { request: Request; env: Env }) => {
	if (!on(env) || !env.PHOTOS) return json({ error: 'not_found' }, 404);
	let b: Record<string, unknown>;
	try { b = await request.json(); } catch { return json({ error: 'bad_json' }, 400); }
	const id = String(b.id ?? '');
	if (!/^[0-9a-f-]{36}$/.test(id) || !STATUS.includes(String(b.status))) return json({ error: 'invalid' }, 400);
	const row = (await env.DB.prepare('SELECT ext, status FROM photos WHERE id = ?').bind(id).all()).results[0] as { ext: Ext; status: string } | undefined;
	if (!row) return json({ error: 'not_found' }, 404);
	if (row.status === 'rejected') return json({ error: 'already_rejected' }, 409); // 拒绝时文件已删除，不可恢复
	await env.DB.prepare('UPDATE photos SET status = ? WHERE id = ?').bind(String(b.status), id).run();
	if (b.status === 'rejected') await env.PHOTOS.delete(`${id}.${row.ext}`);
	return json({ ok: true });
};
