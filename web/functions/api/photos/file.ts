// GET /api/photos/file?id=…   只提供"已审核通过"的图片；固定 Content-Type + nosniff，不让浏览器把它当别的东西解析
import { enabled, notFound, type AuthEnv } from '../../_lib/auth';
import { TYPES, type Ext } from '../../_lib/image';

export const onRequestGet = async ({ request, env }: { request: Request; env: AuthEnv }) => {
	if (!enabled(env, 'photos') || !env.PHOTOS) return notFound();
	const id = new URL(request.url).searchParams.get('id') ?? '';
	if (!/^[0-9a-f-]{36}$/.test(id)) return notFound();
	const row = (await env.DB.prepare("SELECT ext FROM photos WHERE id = ? AND status = 'approved'").bind(id).first()) as { ext: Ext } | null;
	if (!row) return notFound();
	const obj = await env.PHOTOS.get(`${id}.${row.ext}`);
	if (!obj) return notFound();
	return new Response(obj.body, { headers: { 'content-type': TYPES[row.ext], 'x-content-type-options': 'nosniff', 'cache-control': 'public, max-age=86400', 'content-security-policy': "default-src 'none'" } });
};
