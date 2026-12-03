import { describe, it, expect, vi, afterEach } from 'vitest';
import { onRequestGet, onRequestPost } from './publish';

// 极简假 D1：按 SQL 片段返回；audit 行 = [库, 动作, at]
function fakeEnv(audit: { db: 'DB' | 'RULES'; action: string; at: string }[], last?: string, cfg = true) {
	const state: Record<string, string> = last ? { last_published: last } : {};
	const mk = (name: 'DB' | 'RULES') => ({
		prepare(sql: string) {
			let args: unknown[] = [];
			const q = {
				bind: (...a: unknown[]) => { args = a; return q; },
				run: async () => { if (sql.includes("INTO admin_state")) state.last_published = '2026-12-03 15:00:00'; return {}; },
				all: async () => {
					if (sql.includes('FROM admin_state')) return { results: state.last_published ? [{ value: state.last_published }] : [] };
					if (sql.includes('COUNT(*)')) {
						const inSet = (sql.match(/IN \(([^)]*)\)/)![1].match(/'(\w+)'/g) ?? []).map((x) => x.replace(/'/g, ''));
						return { results: [{ n: audit.filter((r) => r.db === name && inSet.includes(r.action) && r.at > String(args[0])).length }] };
					}
					return { results: [] };
				}
			};
			return q;
		}
	});
	return { DB: mk('DB'), RULES: mk('RULES'), ...(cfg ? { GITHUB_TOKEN: 't', GITHUB_REPO: 'o/r' } : {}) } as never;
}
afterEach(() => vi.unstubAllGlobals());

describe('publish', () => {
	const rows = [
		{ db: 'RULES' as const, action: 'feature_edit', at: '2026-12-03 14:40:00' },
		{ db: 'RULES' as const, action: 'segment_revert', at: '2026-12-03 14:41:00' },
		{ db: 'DB' as const, action: 'place_set', at: '2026-12-03 14:42:00' },
		{ db: 'DB' as const, action: 'auto_adopt', at: '2026-12-03 14:43:00' }
	];
	it('统计未发布修改（只数后台动作，不数自动采纳）', async () => {
		const r = await (await onRequestGet({ env: fakeEnv(rows) })).json();
		expect(r).toMatchObject({ pending: 3, last_published: null, configured: true });
	});
	it('发布之后的修改才算未发布', async () => {
		const r = await (await onRequestGet({ env: fakeEnv(rows, '2026-12-03 14:40:30') })).json();
		expect(r.pending).toBe(2);
	});
	it('点发布：触发 repository_dispatch 并记下时间，之后条数归零', async () => {
		const fetchMock = vi.fn(async () => new Response(null, { status: 204 }));
		vi.stubGlobal('fetch', fetchMock);
		const env = fakeEnv(rows);
		expect((await onRequestPost({ env, data: { admin: 'admin-1' } })).status).toBe(200);
		expect(JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body)).toEqual({ event_type: 'data-changed' });
		expect((await (await onRequestGet({ env })).json()).pending).toBe(0);
	});
	it('未配置令牌 → 503，不记发布时间', async () => {
		const env = fakeEnv(rows, undefined, false);
		expect((await onRequestPost({ env, data: {} })).status).toBe(503);
		expect((await (await onRequestGet({ env })).json()).pending).toBe(3);
	});
	it('GitHub 拒绝 → 502', async () => {
		vi.stubGlobal('fetch', async () => new Response('{}', { status: 403 }));
		expect((await onRequestPost({ env: fakeEnv(rows), data: {} })).status).toBe(502);
	});
});
