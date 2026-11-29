import { suggest, distM, type Addr } from './destination';
import type { Place } from './places';

export type Kind = 'address' | 'poi' | 'parking';
export type Hit = Addr & { kind: Kind; icon: string };

const norm = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

const ICON: Record<string, string> = { shop: '🛍', amenity: '📍', tourism: '🏨', railway: '🚆', public_transport: '🚆', leisure: '🏟', building: '🏢', office: '🏢', place: '📍', highway: '🛣', aeroway: '✈' };

type PhotonFeature = { geometry: { coordinates: [number, number] }; properties: { name?: string; street?: string; housenumber?: string; city?: string; postcode?: string; osm_key?: string; osm_value?: string; countrycode?: string } };

/** 地点/商户：Photon（OSM），支持拼写容错；限定法国，按视野中心就近排序 */
export async function suggestPoi(q: string, center: [number, number] | null, f: typeof fetch = fetch, signal?: AbortSignal): Promise<Hit[]> {
	if (q.trim().length < 3) return [];
	try {
		const u = new URL('https://photon.komoot.io/api/');
		u.searchParams.set('q', q.trim());
		u.searchParams.set('limit', '6');
		u.searchParams.set('lang', 'fr');
		if (center) { u.searchParams.set('lat', String(center[0])); u.searchParams.set('lon', String(center[1])); }
		const r = await f(u.toString(), { signal });
		if (!r.ok) return [];
		const j = (await r.json()) as { features?: PhotonFeature[] };
		const out: Hit[] = [];
		for (const x of j.features ?? []) {
			const p = x.properties;
			if (p.countrycode && p.countrycode !== 'FR') continue;
			const name = p.name || [p.housenumber, p.street].filter(Boolean).join(' ');
			if (!name) continue;
			const where = [p.postcode, p.city].filter(Boolean).join(' ');
			const [lon, lat] = x.geometry.coordinates;
			out.push({ label: where ? `${name}, ${where}` : name, lat, lon, kind: 'poi', icon: ICON[p.osm_key ?? ''] ?? '📍' });
		}
		return out;
	} catch { return []; }
}

/** 已加载的停车场按名称匹配（所有词都出现，忽略重音和大小写） */
export function suggestParking(q: string, places: Place[], title: (p: Place) => string, limit = 3): Hit[] {
	const toks = norm(q).split(/\s+/).filter((t) => t.length >= 2);
	if (!toks.length) return [];
	const out: Hit[] = [];
	for (const p of places) {
		const n = norm(title(p));
		if (toks.every((t) => n.includes(t))) { out.push({ label: title(p), lat: p.lat, lon: p.lon, kind: 'parking', icon: '🅿' }); if (out.length >= limit) break; }
	}
	return out;
}

/** 合并去重：同名或 30 m 内视为同一个；顺序 停车场 → 地点 → 地址 */
export function mergeHits(...lists: Hit[][]): Hit[] {
	const out: Hit[] = [];
	for (const h of lists.flat()) {
		if (out.some((o) => norm(o.label) === norm(h.label) || distM([o.lat, o.lon], [h.lat, h.lon]) < 30)) continue;
		out.push(h);
	}
	return out;
}

export async function suggestAll(q: string, center: [number, number] | null, places: Place[], title: (p: Place) => string, signal?: AbortSignal): Promise<Hit[]> {
	const [addr, poi] = await Promise.all([suggest(q, fetch, signal), suggestPoi(q, center, fetch, signal)]);
	const a: Hit[] = addr.map((x) => ({ ...x, kind: 'address', icon: '🏠' }));
	return mergeHits(suggestParking(q, places, title), poi.slice(0, 4), a.slice(0, 4));
}

// ---- 最近搜索 ----
const KEY = 'recentSearches';
const MAX = 8;
export function loadRecent(): Hit[] {
	try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v.filter((x) => x && typeof x.label === 'string' && Number.isFinite(x.lat) && Number.isFinite(x.lon)).slice(0, MAX) : []; } catch { return []; }
}
function save(l: Hit[]) { try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* 隐私模式等：忽略 */ } }
export function addRecent(h: Hit): Hit[] {
	const l = [h, ...loadRecent().filter((x) => x.label !== h.label)].slice(0, MAX);
	save(l); return l;
}
export function removeRecent(label: string): Hit[] { const l = loadRecent().filter((x) => x.label !== label); save(l); return l; }
export function clearRecent(): Hit[] { save([]); return []; }
