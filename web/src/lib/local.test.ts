import { describe, it, expect, beforeEach } from 'vitest';

const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v), removeItem: (k: string) => void store.delete(k) };
import { favorites, toggleFavorite, isFavorite, lastView, saveView, MAX_FAVS } from './local';

beforeEach(() => store.clear());
describe('收藏', () => {
	it('切换与持久化', () => {
		expect(toggleFavorite({ id: 'a', name: 'A' })).toBe(true);
		expect(isFavorite('a')).toBe(true);
		expect(toggleFavorite({ id: 'a', name: 'A' })).toBe(false);
		expect(favorites()).toEqual([]);
	});
	it('最多 MAX_FAVS 条，新的在前', () => {
		for (let i = 0; i < MAX_FAVS + 5; i++) toggleFavorite({ id: 'p' + i, name: 'n' });
		expect(favorites()).toHaveLength(MAX_FAVS);
		expect(favorites()[0].id).toBe('p' + (MAX_FAVS + 4));
	});
	it('损坏的存储内容被忽略', () => { store.set('parking:favs', '{bad'); expect(favorites()).toEqual([]); store.set('parking:favs', '[1,{"id":"x","name":"X"}]'); expect(favorites()).toEqual([{ id: 'x', name: 'X' }]); });
});
describe('记住地图位置', () => {
	it('保存与读取', () => { saveView({ lng: 2.3, lat: 48.8, zoom: 12 }); expect(lastView()).toEqual({ lng: 2.3, lat: 48.8, zoom: 12 }); });
	it('非法值返回 null', () => { store.set('parking:view', JSON.stringify({ lng: 'x', lat: 1, zoom: 12 })); expect(lastView()).toBeNull(); store.set('parking:view', JSON.stringify({ lng: 1, lat: 1, zoom: 99 })); expect(lastView()).toBeNull(); });
});

import { tripSpot, saveTripSpot, clearTripSpot } from './local';
describe('本次出行车位', () => {
	const s = { id: 'st-way-1', name: 'Voirie · Rue X', lat: 48.85, lon: 2.35, fee: 'free', kind: 'street' as const };
	it('保存、读取、清除', () => {
		expect(tripSpot()).toBeNull();
		saveTripSpot(s);
		expect(tripSpot()).toEqual(s);
		clearTripSpot();
		expect(tripSpot()).toBeNull();
	});
	it('损坏的数据返回 null，不抛错', () => {
		store.set('parking:trip', '{"id":1}');
		expect(tripSpot()).toBeNull();
		store.set('parking:trip', 'not json');
		expect(tripSpot()).toBeNull();
	});
	it('不影响收藏', () => { toggleFavorite({ id: 'a', name: 'A' }); saveTripSpot(s); clearTripSpot(); expect(isFavorite('a')).toBe(true); });
});
