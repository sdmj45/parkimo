import { describe, it, expect, vi } from 'vitest';
import { distM, nearby, withDrive, suggest, fetchDrive, walkMin } from './destination';
import type { Place } from './places';

const P = (id: string, lat: number, lon: number, fee: Place['fee'] = 'paid'): Place => ({ id, name: id, type: 'garage', lat, lon, fee, confidence: 'high', sources: [] });
const dest: [number, number] = [48.8566, 2.3522];

describe('nearby', () => {
	const near = P('near', 48.8570, 2.3522), mid = P('mid', 48.8620, 2.3522), far = P('far', 48.90, 2.35), free = P('free', 48.8600, 2.3522, 'free');
	it('只留 1 km 内，按距离升序', () => {
		expect(nearby(dest, [far, mid, near]).map((r) => r.place.id)).toEqual(['near', 'mid']);
	});
	it('仅免费', () => {
		expect(nearby(dest, [near, free], { freeNow: true }).map((r) => r.place.id)).toEqual(['free']);
	});
	it('步行分钟至少 1', () => { expect(walkMin(5)).toBe(1); expect(walkMin(800)).toBe(13); });
	it('距离计算合理（1° 纬度约 111 km）', () => { expect(Math.round(distM([48, 2], [49, 2]) / 1000)).toBe(111); });
});

describe('withDrive：开车+步行最短在前；数据无效时保持距离排序', () => {
	const list = nearby(dest, [P('a', 48.8570, 2.3522), P('b', 48.8620, 2.3522)]);
	it('重排', () => {
		const r = withDrive(list, [30, 5]);
		expect(r.map((x) => x.place.id)).toEqual(['b', 'a']);
		expect(r[0].total).toBe(5 + r[0].walkMin);
	});
	it('null / 长度不符 / 含 null：原样返回', () => {
		for (const d of [null, undefined, [1], [1, null]]) expect(withDrive(list, d as never)).toBe(list);
	});
});

describe('suggest / fetchDrive 的静默失败', () => {
	it('suggest 解析 BAN；过短、出错返回 []', async () => {
		const f = vi.fn(async () => new Response(JSON.stringify({ features: [{ geometry: { coordinates: [2.35, 48.85] }, properties: { label: '1 Rue X 75001 Paris' } }] }))) as unknown as typeof fetch;
		expect(await suggest('1 rue x', f)).toEqual([{ label: '1 Rue X 75001 Paris', lat: 48.85, lon: 2.35 }]);
		expect(await suggest('ab', f)).toEqual([]);
		expect(await suggest('1 rue x', vi.fn(async () => { throw new Error('x'); }) as unknown as typeof fetch)).toEqual([]);
	});
	it('fetchDrive：失败、非 200、minutes 为 null 都返回 null', async () => {
		const list = nearby(dest, [P('a', 48.8570, 2.3522)]);
		expect(await fetchDrive(dest, list, vi.fn(async () => { throw new Error('x'); }) as unknown as typeof fetch)).toBeNull();
		expect(await fetchDrive(dest, list, vi.fn(async () => new Response('', { status: 500 })) as unknown as typeof fetch)).toBeNull();
		expect(await fetchDrive(dest, list, vi.fn(async () => new Response('{"minutes":null}')) as unknown as typeof fetch)).toBeNull();
		expect(await fetchDrive(dest, list, vi.fn(async () => new Response('{"minutes":[7]}')) as unknown as typeof fetch)).toEqual([7]);
	});
});
