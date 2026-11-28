// GET  /api/photos?place_id=…   已审核通过的照片 id 列表（公开）
// POST /api/photos  multipart: place_id, file   需登录；≤3 MB，仅 JPEG/PNG/WebP（按文件头判断）；不得带 EXIF/XMP 元数据；进入"待审核"
import { enabled, notFound, json, currentUser, sameOrigin, type AuthEnv } from '../_lib/auth';
import { MAX_BYTES, sniff, hasMetadata, TYPES } from '../_lib/image';

const DAILY_LIMIT = 5;
const PER_PLACE_LIMIT = 8; // 每个地点最多展示的照片数

export const onRequestGet = async ({ request, env }: { request: Request; env: AuthEnv }) => {
	if (!enabled(env, 'photos')) return notFound();
	const place = new URL(request.url).searchParams.get('place_id') ?? '';
	if (!place || place.length > 100) return json({ error: 'invalid' }, 400);
	const r = await env.DB.prepare("SELECT id, ext FROM photos WHERE place_id = ? AND status = 'approved' ORDER BY created_at DESC LIMIT ?").bind(place, PER_PLACE_LIMIT).all();
	return json({ items: r.results });
};

export const onRequestPost = async ({ request, env }: { request: Request; env: AuthEnv }) => {
	if (!enabled(env, 'photos')) return notFound();
	if (!env.PHOTOS) return json({ error: 'not_configured' }, 503);
	if (!sameOrigin(request)) return json({ error: 'bad_origin' }, 403);
	const user = await currentUser(request, env);
	if (!user) return json({ error: 'login_required' }, 401);
	if (Number(request.headers.get('content-length') ?? 0) > MAX_BYTES + 4096) return json({ error: 'too_large' }, 413);
	let form: FormData;
	try { form = await request.formData(); } catch { return json({ error: 'bad_form' }, 400); }
	const place = String(form.get('place_id') ?? '').slice(0, 100);
	const file = form.get('file');
	if (!place || !(file instanceof File)) return json({ error: 'invalid' }, 400);
	if (file.size === 0 || file.size > MAX_BYTES) return json({ error: 'too_large' }, 413);
	const buf = await file.arrayBuffer();
	const ext = sniff(new Uint8Array(buf, 0, Math.min(16, buf.byteLength)));
	if (!ext) return json({ error: 'bad_type' }, 415);
	if (hasMetadata(new Uint8Array(buf), ext)) return json({ error: 'has_metadata' }, 422); // 带 EXIF/XMP（可能含 GPS）
	const today = (await env.DB.prepare("SELECT COUNT(*) AS n FROM photos WHERE user_id = ? AND created_at >= datetime('now', '-1 day')").bind(user.id).first()) as { n: number };
	if (today.n >= DAILY_LIMIT) return json({ error: 'rate_limited' }, 429);
	const id = crypto.randomUUID();
	await env.PHOTOS.put(`${id}.${ext}`, buf, { httpMetadata: { contentType: TYPES[ext] } });
	await env.DB.prepare('INSERT INTO photos (id, place_id, user_id, ext, bytes) VALUES (?, ?, ?, ?, ?)').bind(id, place, user.id, ext, buf.byteLength).run();
	return json({ ok: true, status: 'pending' });
};
