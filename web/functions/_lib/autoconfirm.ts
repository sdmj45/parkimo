// 反馈自动确认规则（纯函数）。只处理结构化字段（fee / spaces）。
// 自动采纳：同一地点同一字段，≥MIN_VOTES 名独立提交者给出同一个值，且没有任何冲突值。
// 否则：有冲突 → 'conflict'（进人工队列并标出）；票数不够 → 'wait'。
export const MIN_VOTES = 3;
export const AUTO_FIELDS = ['fee', 'spaces'] as const;
export type Vote = { submitter: string; value: string };
export type Decision = { action: 'adopt'; value: string } | { action: 'conflict'; values: string[] } | { action: 'wait'; votes: number };

export function decide(votes: Vote[], min = MIN_VOTES): Decision {
	// 同一提交者只算一票（取其最后一次）
	const by = new Map<string, string>();
	for (const v of votes) if (v.submitter) by.set(v.submitter, v.value);
	const tally = new Map<string, number>();
	for (const val of by.values()) tally.set(val, (tally.get(val) ?? 0) + 1);
	if (tally.size > 1) return { action: 'conflict', values: [...tally.keys()] };
	const [value, n] = [...tally.entries()][0] ?? ['', 0];
	return n >= min ? { action: 'adopt', value } : { action: 'wait', votes: n };
}

const FEES = ['free', 'conditional', 'paid', 'unknown'];
/** 校验结构化提交；非法返回 null */
export function cleanVote(field: unknown, value: unknown): { field: string; value: string } | null {
	if (field === 'fee' && typeof value === 'string' && FEES.includes(value)) return { field, value };
	if (field === 'spaces') {
		const n = Number(value);
		if (Number.isInteger(n) && n >= 0 && n <= 20000) return { field, value: String(n) };
	}
	return null;
}

export async function submitterHash(ip: string | null, salt: string): Promise<string> {
	if (!ip) return '';
	const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${salt}|${ip}`));
	return [...new Uint8Array(d)].slice(0, 12).map((b) => b.toString(16).padStart(2, '0')).join('');
}
