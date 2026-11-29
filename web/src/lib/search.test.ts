import { describe, it, expect, vi, beforeEach } from 'vitest';
import { suggestPoi, suggestParking, mergeHits, addRecent, loadRecent, removeRecent, clearRecent, type Hit } from './search';
import type { Place } from './places';

const H = (label: string, lat = 48.8, lon = 2.3, kind: Hit['kind'] = 'poi'): Hit => ({ label, lat, lon, kind, icon: '📍' });
const P = (id: string, name: string): Place => ({ id, name, type: 'garage', lat: 48.7, lon: 2.4, fee: 'paid', confidence: 'high', sources: [] });

describe('suggestPoi', () => {
	it('解析 Photon，跳过非法国和无名称，请求带中心点', async () => {
		const f = vi.fn(async () => ({ ok: true, json: async () => ({ features: [
			{ geometry: { coordinates: [2.385, 48.759] }, properties: { name: 'IKEA', city: 'Thiais', postcode: '94320', osm_key: 'shop', countrycode: 'FR' } },
			{ geometry: { coordinates: [4, 50] }, properties: { name: 'IKEA', city: 'Bruxelles', countrycode: 'BE' } },
			{ geometry: { coordinates: [2, 48] }, properties: {} }
		] }) })) as unknown as typeof fetch;
		const r = await suggestPoi('Ikea thias', [48.85, 2.35], f);
		expect(r).toHaveLength(1);
		expect(r[0]).toMatchObject({ label: 'IKEA, 94320 Thiais', icon: '🛍', kind: 'poi' });
		expect(String((f as unknown as ReturnType<typeof vi.fn>).mock.calls[0][0])).toContain('lat=48.85');
	});
	it('过短或失败返回空', async () => {
		expect(await suggestPoi('ab', null)).toEqual([]);
		expect(await suggestPoi('abcd', null, (async () => { throw new Error('x'); }) as never)).toEqual([]);
	});
});

describe('suggestParking / mergeHits', () => {
	it('忽略重音，所有词都要匹配', () => {
		const l = [P('1', 'Parking Gare de Lyon'), P('2', 'Parking Café')];
		expect(suggestParking('gare lyon', l, (p) => p.name).map((x) => x.label)).toEqual(['Parking Gare de Lyon']);
		expect(suggestParking('cafe', l, (p) => p.name)).toHaveLength(1);
	});
	it('同名或 30 m 内去重，保留靠前的', () => {
		expect(mergeHits([H('A')], [H('a'), H('B', 48.80001, 2.30001), H('C', 49, 3)]).map((x) => x.label)).toEqual(['A', 'C']);
	});
});

describe('最近搜索', () => {
	beforeEach(() => { const m = new Map<string, string>(); vi.stubGlobal('localStorage', { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => void m.set(k, v) }); });
	it('最新在前、去重、最多 8 条，可单删和清空', () => {
		for (let i = 0; i < 10; i++) addRecent(H('x' + i, 48 + i / 100));
		addRecent(H('x5', 48.05));
		const l = loadRecent();
		expect(l).toHaveLength(8); expect(l[0].label).toBe('x5'); expect(l.filter((x) => x.label === 'x5')).toHaveLength(1);
		expect(removeRecent('x5')).toHaveLength(7);
		expect(clearRecent()).toEqual([]); expect(loadRecent()).toEqual([]);
	});
	it('损坏的存储内容不报错', () => { localStorage.setItem('recentSearches', '{bad'); expect(loadRecent()).toEqual([]); });
});
