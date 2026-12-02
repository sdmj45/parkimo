// 目的地搜索：BAN 地址提示（法国政府，免费、无需密钥）+ 附近停车场排序。
import { nowStatus, type Place } from './places';

export type Addr = { label: string; lat: number; lon: number };
export type Ranked = { place: Place; distM: number; walkMin: number; driveMin: number | null; total: number | null };

export const RADIUS_M = 1000;
const WALK_M_PER_MIN = 80; // 约 4.8 km/h
const DETOUR = 1.3; // 直线距离 → 步行路程的经验系数

export function distM(a: [number, number], b: [number, number]): number {
	const r = Math.PI / 180, dLat = (b[0] - a[0]) * r, dLon = (b[1] - a[1]) * r;
	const h = Math.sin(dLat / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dLon / 2) ** 2;
	return 2 * 6371000 * Math.asin(Math.sqrt(h));
}
export const walkMin = (m: number) => Math.max(1, Math.round((m * DETOUR) / WALK_M_PER_MIN));

/** 以目的地为中心 RADIUS_M 内的停车场，按直线距离升序 */
export function nearby(dest: [number, number], places: Place[], opts: { freeNow?: boolean; open?: boolean; radius?: number } = {}, at = new Date(), limit = 8): Ranked[] {
	return places
		.filter((p) => {
			if (!opts.freeNow && !opts.open) return true;
			const s = nowStatus(p, at);
			return opts.freeNow ? s === 'free' : s !== 'closed';
		})
		.map((p) => { const d = distM(dest, [p.lat, p.lon]); return { place: p, distM: d, walkMin: walkMin(d), driveMin: null, total: null } as Ranked; })
		.filter((r) => r.distM <= (opts.radius ?? RADIUS_M))
		.sort((a, b) => a.distM - b.distM)
		.slice(0, limit);
}

/** 用开车时间（分钟，与 list 同序）重排：开车 + 步行总时间最短在前；无效数据一律保持按距离排序 */
export function withDrive(list: Ranked[], drive: (number | null)[] | null | undefined): Ranked[] {
	if (!drive || drive.length !== list.length || drive.some((m) => typeof m !== 'number')) return list;
	return list.map((r, i) => ({ ...r, driveMin: drive[i]!, total: drive[i]! + r.walkMin })).sort((a, b) => a.total! - b.total! || a.distM - b.distM);
}

export async function suggest(q: string, f: typeof fetch = fetch, signal?: AbortSignal): Promise<Addr[]> {
	if (q.trim().length < 3) return [];
	try {
		const r = await f(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(q.trim())}&limit=5&autocomplete=1`, { signal });
		if (!r.ok) return [];
		const j = (await r.json()) as { features?: { geometry: { coordinates: [number, number] }; properties: { label: string } }[] };
		return (j.features ?? []).map((x) => ({ label: x.properties.label, lon: x.geometry.coordinates[0], lat: x.geometry.coordinates[1] }));
	} catch { return []; }
}

/** 向服务端要开车时间；任何失败都返回 null（静默） */
export async function fetchDrive(origin: [number, number], list: Ranked[], f: typeof fetch = fetch): Promise<(number | null)[] | null> {
	if (!list.length) return null;
	try {
		const r = await f('/api/route-rank', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ o: origin, c: list.map((x) => [x.place.lat, x.place.lon]) }), signal: AbortSignal.timeout(5000) });
		if (!r.ok) return null;
		const m = ((await r.json()) as { minutes?: unknown }).minutes;
		return Array.isArray(m) ? (m as (number | null)[]) : null;
	} catch { return null; }
}

// ---- 路边路段（来自 /layers/street 分块）----
export type StreetFeat = { id: string; x: number; y: number; a?: string; f?: string; i?: unknown; pt?: unknown; g?: number[][]; pg?: number[][]; [k: string]: unknown };
export type StreetHit = { f: StreetFeat; distM: number; walkMin: number };

/** 点到路段的最近距离（取形状顶点和中心点里最近的，路段不长，足够准确） */
export function streetDist(pt: [number, number], f: StreetFeat): number {
	const pts: number[][] = [[f.x, f.y], ...(Array.isArray(f.g) ? f.g : []), ...(Array.isArray(f.pg) ? f.pg : [])];
	let best = Infinity;
	for (const c of pts) best = Math.min(best, distM(pt, [c[1], c[0]]));
	return best;
}
/** 目的地 RADIUS_M 内的路边路段，按距离升序；freeOnly 只留明确免费（不含推断） */
export function nearbyStreets(dest: [number, number], feats: StreetFeat[], opts: { freeOnly?: boolean; limit?: number; radius?: number } = {}): StreetHit[] {
	const out: StreetHit[] = [];
	for (const f of feats) {
		if (opts.freeOnly && (f.f !== 'free' || f.i)) continue;
		const d = streetDist(dest, f);
		if (d <= (opts.radius ?? RADIUS_M)) out.push({ f, distM: d, walkMin: walkMin(d) });
	}
	out.sort((a, b) => a.distM - b.distM);
	return out.slice(0, opts.limit ?? 8);
}
/** 路段的高亮形状：线优先，其次面，否则中心点 */
export function streetGeometry(f: StreetFeat): { type: 'LineString'; coordinates: number[][] } | { type: 'Polygon'; coordinates: number[][][] } | { type: 'Point'; coordinates: number[] } {
	if (Array.isArray(f.g) && f.g.length > 1) return { type: 'LineString', coordinates: f.g };
	if (Array.isArray(f.pg) && f.pg.length > 2) return { type: 'Polygon', coordinates: [[...f.pg, f.pg[0]]] };
	return { type: 'Point', coordinates: [f.x, f.y] };
}
/** 离某点最近的有名路段的街名（max 米内），给没有名字/地址的停车场补标题 */
export function nearestStreetName(pt: [number, number], feats: StreetFeat[], max = 50): string | null {
	let best: string | null = null, bd = max;
	for (const f of feats) {
		if (!f.a) continue;
		const d = streetDist(pt, f);
		if (d <= bd) { bd = d; best = String(f.a); }
	}
	return best;
}

export type FeeMode = 'all' | 'free' | 'paid';
export type Mixed = { kind: 'place' | 'street'; id: string; distM: number; walkMin: number; fee: Place['fee']; verified: boolean; r?: Ranked; h?: StreetHit };

/** 停车场 + 路边路段合并：已核实的按离目的地距离升序在前，待核实（收费未知或仅推断）单独排在后面；mode 筛免费/收费（有条件免费算免费） */
export function mergeNearby(places: Ranked[], streets: StreetHit[], mode: FeeMode = 'all'): Mixed[] {
	const ps: Mixed[] = places.map((r) => ({ kind: 'place', id: r.place.id, distM: r.distM, walkMin: r.walkMin, fee: r.place.fee, verified: r.place.fee !== 'unknown', r }));
	const ss: Mixed[] = streets.map((h) => {
		const known = (h.f.f === 'free' || h.f.f === 'paid') && !h.f.i;
		return { kind: 'street', id: h.f.id, distM: h.distM, walkMin: h.walkMin, fee: known ? (h.f.f as Place['fee']) : 'unknown', verified: known, h };
	});
	const ok = (m: Mixed) => mode === 'all' || (mode === 'free' ? m.fee === 'free' || m.fee === 'conditional' : m.fee === 'paid');
	return [...ps, ...ss].filter(ok).sort((a, b) => Number(b.verified) - Number(a.verified) || a.distM - b.distM);
}

export type Groups = { free: Mixed[]; paid: Mixed[]; unsure: Mixed[] };
/** 规划视图的三组：确定免费（含有条件免费）、确定收费、待核实；每组按离目的地的距离升序，且都在半径内 */
export function groupNearby(places: Ranked[], streets: StreetHit[], radius: number): Groups {
	const all = mergeNearby(places, streets, 'all').filter((m) => m.distM <= radius);
	const by = (a: Mixed, b: Mixed) => a.distM - b.distM;
	return {
		free: all.filter((m) => m.verified && (m.fee === 'free' || m.fee === 'conditional')).sort(by),
		paid: all.filter((m) => m.verified && m.fee === 'paid').sort(by),
		unsure: all.filter((m) => !m.verified).sort(by)
	};
}
