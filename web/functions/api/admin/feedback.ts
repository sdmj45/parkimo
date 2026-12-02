// GET /api/admin/feedback?status=new|accepted|rejected   列出反馈（最多 200 条，新的在前）
// POST /api/admin/feedback {id, status, patch?}           修改状态；accepted 时若配置了 GITHUB_TOKEN/GITHUB_REPO，会触发工作流改数据并开 PR（patch 为白名单字段）
import type { AdminEnv } from './_middleware';
import { cleanPatch, dispatchCorrection, type DispatchEnv, type FeedbackRow } from '../../_lib/correction';

const STATUS = ['new', 'accepted', 'rejected'];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

export const onRequestGet = async ({ request, env }: { request: Request; env: AdminEnv }) => {
	const status = new URL(request.url).searchParams.get('status') ?? 'new';
	if (!STATUS.includes(status)) return json({ error: 'invalid' }, 400);
	const r = await env.DB.prepare('SELECT id, place_id, kind, message, contact, lang, status, created_at, field, value, auto FROM feedback WHERE status = ? ORDER BY id DESC LIMIT 200').bind(status).all();
	return json({ items: r.results });
};

export const onRequestPost = async ({ request, env }: { request: Request; env: AdminEnv & DispatchEnv }) => {
	let b: Record<string, unknown>;
	try {
		b = await request.json();
	} catch {
		return json({ error: 'bad_json' }, 400);
	}
	const id = Number(b.id);
	if (!Number.isInteger(id) || !STATUS.includes(String(b.status))) return json({ error: 'invalid' }, 400);
	const row = (await env.DB.prepare('SELECT id, place_id, kind, message, status FROM feedback WHERE id = ?').bind(id).all()).results[0] as (FeedbackRow & { status: string }) | undefined;
	if (!row) return json({ error: 'not_found' }, 404);
	await env.DB.prepare('UPDATE feedback SET status = ? WHERE id = ?').bind(String(b.status), id).run();
	// 只在 new → accepted 时触发一次，避免重复开 PR
	const github = b.status === 'accepted' && row.status !== 'accepted' ? await dispatchCorrection(env, row, cleanPatch(b.patch)) : 'skipped';
	// 触发失败时把状态还原，管理员才能再次批准重试（否则会卡在 accepted 且没有 PR）
	if (github === 'failed') await env.DB.prepare('UPDATE feedback SET status = ? WHERE id = ?').bind(row.status, id).run();
	return json({ ok: true, github });
};
