// 「不绕路」排序的服务端：用 OpenRouteService matrix 一次算出用户位置到各候选停车场的开车时间。
// 任何问题（没配密钥、额度接近用完、超时、出错、ORS 返回 429）都返回 null；调用方对用户完全静默，退回按距离排序。
export interface RankEnv { ORS_API_KEY?: string; ORS_DAILY_LIMIT?: string; ORS_KV?: KV }
export interface KV { get(k: string): Promise<string | null>; put(k: string, v: string, o?: { expirationTtl?: number }): Promise<void> }
export type Pt = [number, number]; // [lat, lon]
export interface Store { get(k: string): Promise<number>; put(k: string, n: number): Promise<void> }

const MAX_CANDIDATES = 20;
const DEFAULT_LIMIT = 500; // ORS 免费版 matrix 约 500 次/天；有更高额度时用 ORS_DAILY_LIMIT 覆盖
const SOFT = 0.9; // 用到 90% 就提前切到距离排序
const TIMEOUT_MS = 4000;

export const dayKey = (d = new Date()) => `ors-count-${d.toISOString().slice(0, 10)}`;
const valid = (p: unknown): p is Pt => Array.isArray(p) && p.length === 2 && p.every((x) => typeof x === 'number' && Number.isFinite(x)) && Math.abs(p[0]) <= 90 && Math.abs(p[1]) <= 180;

export function parseBody(b: unknown): { o: Pt; c: Pt[] } | null {
	const x = b as { o?: unknown; c?: unknown } | null;
	if (!x || !valid(x.o) || !Array.isArray(x.c) || x.c.length === 0 || x.c.length > MAX_CANDIDATES || !x.c.every(valid)) return null;
	return { o: x.o, c: x.c };
}

export const cacheKey = (o: Pt, c: Pt[]) => `https://route-rank.invalid/${o.map((v) => v.toFixed(3)).join(',')}/${c.map((p) => p.map((v) => v.toFixed(5)).join(',')).join(';')}`;

/** 返回每个候选的开车分钟数（数组，个别可为 null）；不可用时返回 null */
export async function driveMinutes(env: RankEnv, o: Pt, c: Pt[], store: Store, f: typeof fetch = fetch, now = new Date()): Promise<(number | null)[] | null> {
	try {
		if (!env.ORS_API_KEY) return null;
		const limit = Number(env.ORS_DAILY_LIMIT) || DEFAULT_LIMIT;
		const key = dayKey(now);
		const used = await store.get(key);
		if (used >= Math.floor(limit * SOFT)) return null;
		await store.put(key, used + 1); // 先计数再请求：并发时宁可少算可用次数
		const ctl = new AbortController();
		const timer = setTimeout(() => ctl.abort(), TIMEOUT_MS);
		try {
			const r = await f('https://api.openrouteservice.org/v2/matrix/driving-car', {
				method: 'POST', signal: ctl.signal,
				headers: { Authorization: env.ORS_API_KEY, 'content-type': 'application/json' },
				body: JSON.stringify({ locations: [[o[1], o[0]], ...c.map((p) => [p[1], p[0]])], sources: [0], destinations: c.map((_, i) => i + 1), metrics: ['duration'] })
			});
			if (r.status === 429) { await store.put(key, limit); return null; } // 额度已满：今天不再请求
			if (!r.ok) return null;
			const d = ((await r.json()) as { durations?: (number | null)[][] }).durations?.[0];
			if (!Array.isArray(d) || d.length !== c.length) return null;
			return d.map((s) => (typeof s === 'number' && Number.isFinite(s) ? Math.round(s / 60) : null));
		} finally { clearTimeout(timer); }
	} catch { return null; }
}

export const kvStore = (kv: KV): Store => ({
	get: async (k) => Number(await kv.get(k)) || 0,
	put: (k, n) => kv.put(k, String(n), { expirationTtl: 172800 })
});
export const cacheStore = (cache: { match(r: string): Promise<Response | undefined>; put(r: string, res: Response): Promise<void> }): Store => ({
	get: async (k) => Number(await (await cache.match(`https://route-rank.invalid/${k}`))?.text()) || 0,
	put: (k, n) => cache.put(`https://route-rank.invalid/${k}`, new Response(String(n), { headers: { 'cache-control': 'max-age=172800' } }))
});
