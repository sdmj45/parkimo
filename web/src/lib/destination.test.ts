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

import { nearbyStreets, streetGeometry, nearestStreetName, type StreetFeat } from './destination';
describe('路边路段', () => {
	const S = (id: string, x: number, y: number, extra: Partial<StreetFeat> = {}): StreetFeat => ({ id, x, y, ...extra });
	const near = S('n', 2.3522, 48.8570, { a: 'Rue A', f: 'free' }), inf = S('i', 2.3522, 48.8572, { f: 'free', i: 1 }), far = S('f', 2.3522, 48.90);
	it('只留 1 km 内，按距离升序；freeOnly 去掉推断', () => {
		expect(nearbyStreets(dest, [far, inf, near]).map((r) => r.f.id)).toEqual(['n', 'i']);
		expect(nearbyStreets(dest, [far, inf, near], { freeOnly: true }).map((r) => r.f.id)).toEqual(['n']);
	});
	it('用形状顶点算距离：中心远但线经过目的地也算近', () => {
		const line = S('l', 2.40, 48.86, { g: [[2.3522, 48.8566], [2.40, 48.86]] });
		expect(nearbyStreets(dest, [line])[0].distM).toBeLessThan(5);
	});
	it('高亮形状：线 > 面 > 点', () => {
		expect(streetGeometry(S('a', 1, 2, { g: [[1, 2], [3, 4]] })).type).toBe('LineString');
		expect(streetGeometry(S('a', 1, 2, { pg: [[1, 2], [3, 4], [5, 6]] })).type).toBe('Polygon');
		expect(streetGeometry(S('a', 1, 2)).type).toBe('Point');
	});
	it('补街道名：50 m 内最近的有名路段', () => {
		expect(nearestStreetName(dest, [near, far])).toBe('Rue A');
		expect(nearestStreetName([48.80, 2.30], [near])).toBeNull();
	});
});

import { mergeNearby } from './destination';
describe('mergeNearby：停车场+街段合并排序', () => {
	const pk = (id: string, lat: number, fee: Place['fee']) => nearby(dest, [P(id, lat, 2.3522, fee)])[0];
	const st = (id: string, y: number, f?: string, i?: unknown) => ({ f: { id, x: 2.3522, y, f, i }, distM: distM(dest, [y, 2.3522]), walkMin: 1 });
	const places = [pk('p-far', 48.8610, 'paid'), pk('p-unk', 48.8567, 'unknown')];
	const streets = [st('s-near', 48.8575, 'free'), st('s-unk', 48.8568), st('s-inf', 48.8569, 'free', 1)];
	it('已核实按距离在前，待核实（含推断）排后', () => {
		expect(mergeNearby(places, streets).map((m) => m.id)).toEqual(['s-near', 'p-far', 'p-unk', 's-unk', 's-inf']);
	});
	it('免费 / 收费筛选', () => {
		expect(mergeNearby(places, streets, 'free').map((m) => m.id)).toEqual(['s-near']);
		expect(mergeNearby(places, streets, 'paid').map((m) => m.id)).toEqual(['p-far']);
	});
});

import { groupNearby } from './destination';
import { circlePolygon, circleBounds } from './layers';
describe('groupNearby：三组 + 半径', () => {
	const pk = (id: string, lat: number, fee: Place['fee']) => nearby(dest, [P(id, lat, 2.3522, fee)])[0];
	const st = (id: string, y: number, f?: string, i?: unknown, pt?: unknown) => ({ f: { id, x: 2.3522, y, f, i, pt }, distM: distM(dest, [y, 2.3522]), walkMin: 1 });
	const places = [pk('p-paid', 48.8580, 'paid'), pk('p-free', 48.8575, 'free'), pk('p-cond', 48.8590, 'conditional'), pk('p-unk', 48.8570, 'unknown')];
	const streets = [st('s-free', 48.8567, 'free'), st('s-paid', 48.8568, 'paid'), st('s-part', 48.8569, 'paid', undefined, 1), st('s-unk', 48.8571), st('s-inf', 48.8572, 'free', 1)];
	it('确定免费（含有条件免费）/ 确定收费（含分段收费）/ 待核实（含推断、无数据）', () => {
		const g = groupNearby(places, streets, 1000);
		expect(g.free.map((m) => m.id)).toEqual(['s-free', 'p-free', 'p-cond']);
		expect(g.paid.map((m) => m.id)).toEqual(['s-paid', 's-part', 'p-paid']);
		expect(g.unsure.map((m) => m.id)).toEqual(['p-unk', 's-unk', 's-inf']);
	});
	it('每组按距离升序；推断街段绝不进入"确定免费"', () => {
		const g = groupNearby(places, streets, 1000);
		for (const k of ['free', 'paid', 'unsure'] as const) expect(g[k].map((m) => m.distM)).toEqual([...g[k].map((m) => m.distM)].sort((a, b) => a - b));
		expect(g.free.some((m) => m.id === 's-inf')).toBe(false);
	});
	it('半径过滤：50 m 内只剩最近的几条', () => {
		const g = groupNearby(places, streets, 50);
		const ids = [...g.free, ...g.paid, ...g.unsure].map((m) => m.id);
		expect(ids).toContain('s-free');
		expect(ids).not.toContain('p-cond');
	});
	it('nearby / nearbyStreets 支持 radius', () => {
		expect(nearby(dest, [P('a', 48.8570, 2.3522), P('b', 48.8620, 2.3522)], { radius: 100 }).map((r) => r.place.id)).toEqual(['a']);
		expect(nearbyStreets(dest, [st('x', 48.8567, 'free'), st('y', 48.8620, 'free')].map((r) => r.f), { radius: 100 }).map((r) => r.f.id)).toEqual(['x']);
	});
});

describe('范围圈', () => {
	it('圆上每个点离中心约 r 米，首尾闭合', () => {
		const c: [number, number] = [48.8566, 2.3522], poly = circlePolygon(c, 500), ring = poly.geometry.coordinates[0];
		expect(ring[0]).toEqual(ring[ring.length - 1]);
		for (const [lon, lat] of ring) expect(Math.abs(distM(c, [lat, lon]) - 500)).toBeLessThan(5);
	});
	it('外包框包住整个圆', () => {
		const c: [number, number] = [48.8566, 2.3522], [w, s, e, n] = circleBounds(c, 1000);
		expect(distM(c, [c[0], w])).toBeGreaterThan(990); expect(distM(c, [c[0], e])).toBeLessThan(1010);
		expect(distM(c, [s, c[1]])).toBeGreaterThan(990); expect(distM(c, [n, c[1]])).toBeLessThan(1010);
	});
});
