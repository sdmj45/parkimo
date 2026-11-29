import { describe, it, expect, vi } from 'vitest';
import { driveMinutes, parseBody, dayKey, type Store } from './rank';

const mem = (init = 0): Store & { n: number } => { const s = { n: init, get: async () => s.n, put: async (_k: string, n: number) => { s.n = n; } }; return s; };
const o: [number, number] = [48.85, 2.35], c: [number, number][] = [[48.86, 2.36], [48.87, 2.37]];
const ok = (durations: unknown) => vi.fn(async () => new Response(JSON.stringify({ durations }), { status: 200 })) as unknown as typeof fetch;

describe('driveMinutes（任何异常都静默返回 null）', () => {
	it('正常：秒 → 分钟，并计数', async () => {
		const s = mem();
		expect(await driveMinutes({ ORS_API_KEY: 'k' }, o, c, s, ok([[300, 610]]))).toEqual([5, 10]);
		expect(s.n).toBe(1);
	});
	it('没配密钥：不请求', async () => {
		const f = ok([[1, 2]]);
		expect(await driveMinutes({}, o, c, mem(), f)).toBeNull();
		expect(f).not.toHaveBeenCalled();
	});
	it('接近额度（90%）：提前切换，不请求', async () => {
		const f = ok([[1, 2]]);
		expect(await driveMinutes({ ORS_API_KEY: 'k', ORS_DAILY_LIMIT: '100' }, o, c, mem(90), f)).toBeNull();
		expect(f).not.toHaveBeenCalled();
		expect(await driveMinutes({ ORS_API_KEY: 'k', ORS_DAILY_LIMIT: '100' }, o, c, mem(89), f)).toEqual([0, 0]);
	});
	it('ORS 返回 429：返回 null 并把当天标记为用完', async () => {
		const s = mem();
		const f = vi.fn(async () => new Response('{}', { status: 429 })) as unknown as typeof fetch;
		expect(await driveMinutes({ ORS_API_KEY: 'k', ORS_DAILY_LIMIT: '100' }, o, c, s, f)).toBeNull();
		expect(s.n).toBe(100);
		expect(await driveMinutes({ ORS_API_KEY: 'k', ORS_DAILY_LIMIT: '100' }, o, c, s, f)).toBeNull();
		expect(f).toHaveBeenCalledTimes(1);
	});
	it('出错 / 抛异常 / 超时 / 数据不对：null', async () => {
		const env = { ORS_API_KEY: 'k' };
		expect(await driveMinutes(env, o, c, mem(), vi.fn(async () => new Response('x', { status: 500 })) as unknown as typeof fetch)).toBeNull();
		expect(await driveMinutes(env, o, c, mem(), vi.fn(async () => { throw new Error('net'); }) as unknown as typeof fetch)).toBeNull();
		expect(await driveMinutes(env, o, c, mem(), ok([[1]]))).toBeNull();
		const hang = vi.fn((_u: unknown, init: RequestInit) => new Promise((_, rej) => init.signal!.addEventListener('abort', () => rej(new Error('abort'))))) as unknown as typeof fetch;
		vi.useFakeTimers();
		const p = driveMinutes(env, o, c, mem(), hang);
		await vi.advanceTimersByTimeAsync(4100);
		expect(await p).toBeNull();
		vi.useRealTimers();
	});
	it('存储本身出错也静默', async () => {
		const bad: Store = { get: async () => { throw new Error('kv'); }, put: async () => {} };
		expect(await driveMinutes({ ORS_API_KEY: 'k' }, o, c, bad, ok([[1, 2]]))).toBeNull();
	});
	it('按 UTC 日期分计数', () => { expect(dayKey(new Date('2026-11-29T23:59:00Z'))).toBe('ors-count-2026-11-29'); });
});

describe('parseBody', () => {
	it('合法与非法输入', () => {
		expect(parseBody({ o, c })).toEqual({ o, c });
		expect(parseBody({ o, c: [] })).toBeNull();
		expect(parseBody({ o: [100, 2], c })).toBeNull();
		expect(parseBody({ o, c: Array(21).fill([48, 2]) })).toBeNull();
		expect(parseBody(null)).toBeNull();
	});
});
