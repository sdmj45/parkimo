// 纠错 → GitHub：管理员批准反馈时，把"补丁"通过 repository_dispatch 发给 GitHub Actions，由工作流改 data 并开 PR。
// 只允许白名单字段；反馈原文只作为 PR 说明的数据，不会进入 shell。
export const PATCH_FIELDS = { hours: 'string', fee: 'enum', rateNote: 'string', spaces: 'int', address: 'string', freeRule: 'string', notes: 'string', operator: 'string', add_source: 'url' } as const;
const FEES = ['free', 'conditional', 'paid', 'unknown'];

/** 校验并清理补丁；非法字段直接丢弃，返回 null 表示没有可用补丁 */
export function cleanPatch(raw: unknown): Record<string, string | number> | null {
	if (!raw || typeof raw !== 'object') return null;
	const out: Record<string, string | number> = {};
	for (const [k, kind] of Object.entries(PATCH_FIELDS)) {
		const v = (raw as Record<string, unknown>)[k];
		if (v === undefined || v === null || v === '') continue;
		if (kind === 'string' && typeof v === 'string' && v.length <= 300) out[k] = v.trim();
		else if (kind === 'enum' && typeof v === 'string' && FEES.includes(v)) out[k] = v;
		else if (kind === 'int' && typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 20000) out[k] = v;
		else if (kind === 'url' && typeof v === 'string' && /^https:\/\/[^\s]{3,300}$/.test(v)) out[k] = v;
	}
	return Object.keys(out).length ? out : null;
}

export interface DispatchEnv { GITHUB_TOKEN?: string; GITHUB_REPO?: string }
export type FeedbackRow = { id: number; place_id: string; kind: string; message: string };

/** 触发 repository_dispatch（事件类型 feedback-accepted）；未配置时返回 not_configured，不报错 */
export async function dispatchCorrection(env: DispatchEnv, row: FeedbackRow, patch: Record<string, string | number> | null): Promise<'sent' | 'not_configured' | 'failed'> {
	if (!env.GITHUB_TOKEN || !env.GITHUB_REPO || !/^[\w.-]+\/[\w.-]+$/.test(env.GITHUB_REPO)) return 'not_configured';
	let res: Response;
	try {
		res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/dispatches`, {
		method: 'POST',
		headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'parking-admin', 'content-type': 'application/json' },
		body: JSON.stringify({ event_type: 'feedback-accepted', client_payload: { id: row.id, place_id: row.place_id, kind: row.kind, message: row.message.slice(0, 1000), patch } })
		});
	} catch {
		return 'failed';
	}
	return res.status === 204 ? 'sent' : 'failed';
}

/** 数据（覆盖层/路段规则）变更后触发重新部署（deploy.yml 监听 repository_dispatch: data-changed）；未配置时静默跳过 */
export async function dispatchDeploy(env: DispatchEnv): Promise<'sent' | 'not_configured' | 'failed'> {
	if (!env.GITHUB_TOKEN || !env.GITHUB_REPO || !/^[\w.-]+\/[\w.-]+$/.test(env.GITHUB_REPO)) return 'not_configured';
	try {
		const res = await fetch(`https://api.github.com/repos/${env.GITHUB_REPO}/dispatches`, {
			method: 'POST',
			headers: { authorization: `Bearer ${env.GITHUB_TOKEN}`, accept: 'application/vnd.github+json', 'user-agent': 'parking-admin', 'content-type': 'application/json' },
			body: JSON.stringify({ event_type: 'data-changed' })
		});
		return res.status === 204 ? 'sent' : 'failed';
	} catch {
		return 'failed';
	}
}
