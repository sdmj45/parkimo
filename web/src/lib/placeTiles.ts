// 按视野加载停车地点：0.1° 网格分块（构建时由 scripts/build-place-tiles.mjs 生成）
import type { Place } from './places';

export const PLACES_MIN_ZOOM = 10;
type Index = { cell: number; cells: string[] };
let indexP: Promise<Index> | null = null;
const index = () => (indexP ??= fetch('/places/index.json').then((r) => r.json()));
const cache = new Map<string, Promise<Place[]>>();

export function loadTile(key: string): Promise<Place[]> {
	let p = cache.get(key);
	if (!p) {
		p = fetch(`/places/${key}.json`).then((r) => (r.ok ? r.json() : [])).catch(() => { cache.delete(key); return []; });
		cache.set(key, p);
	}
	return p;
}

/** 视野 [w,s,e,n] 内、确有数据的格子里的全部地点 */
export async function placesIn(b: [number, number, number, number]): Promise<Place[]> {
	const idx = await index();
	const have = new Set(idx.cells);
	const keys: string[] = [];
	for (let cx = Math.floor(b[0] / idx.cell); cx <= Math.floor(b[2] / idx.cell); cx++)
		for (let cy = Math.floor(b[1] / idx.cell); cy <= Math.floor(b[3] / idx.cell); cy++) if (have.has(`${cx}_${cy}`)) keys.push(`${cx}_${cy}`);
	return (await Promise.all(keys.map(loadTile))).flat();
}
