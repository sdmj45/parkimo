// 按视野加载的图层（充电桩 / 无障碍车位 / 送货区）：0.05° 网格分块，只取当前视野内的格子
export type LayerName = 'ev' | 'pmr' | 'delivery' | 'street';
export const LAYERS: LayerName[] = ['ev', 'pmr', 'delivery', 'street'];
export const LAYER_COLOR: Record<LayerName, string> = { ev: '#0ea5e9', pmr: '#7c3aed', delivery: '#ea580c', street: '#16a34a' };
export const LAYER_MIN_ZOOM = 12;

type Index = { cell: number; layers: Record<LayerName, { count: number; cells: string[]; cell?: number }> };
export type LayerFeature = { id: string; x: number; y: number; [k: string]: unknown };

let indexP: Promise<Index> | null = null;
const index = () => (indexP ??= fetch('/layers/index.json').then((r) => r.json()));
const cache = new Map<string, Promise<LayerFeature[]>>();

/** 返回视野 [w,s,e,n] 内涉及的、且确有数据的格子 key */
export async function cellsFor(layer: LayerName, b: [number, number, number, number]) {
	const idx = await index();
	if (!idx.layers[layer]) return []; // 该图层尚无数据
	const have = new Set(idx.layers[layer].cells);
	const out: string[] = [];
	const cell = idx.layers[layer].cell ?? idx.cell;
	for (let cx = Math.floor(b[0] / cell); cx <= Math.floor(b[2] / cell); cx++)
		for (let cy = Math.floor(b[1] / cell); cy <= Math.floor(b[3] / cell); cy++) if (have.has(`${cx}_${cy}`)) out.push(`${cx}_${cy}`);
	return out;
}

export function loadCell(layer: LayerName, key: string): Promise<LayerFeature[]> {
	const k = `${layer}/${key}`;
	let p = cache.get(k);
	if (!p) {
		p = fetch(`/layers/${k}.json`).then((r) => (r.ok ? r.json() : [])).catch(() => { cache.delete(k); return []; });
		cache.set(k, p);
	}
	return p;
}

export const toGeoJSON = (fs: LayerFeature[]) => ({
	type: 'FeatureCollection' as const,
	features: fs.map((f) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [f.x, f.y] }, properties: f }))
});
