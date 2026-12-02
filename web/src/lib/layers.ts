// 按视野加载的图层（充电桩 / 无障碍车位 / 送货区）：0.05° 网格分块，只取当前视野内的格子
export type LayerName = 'ev' | 'pmr' | 'delivery' | 'street';
export const LAYERS: LayerName[] = ['ev', 'pmr', 'delivery', 'street'];
export const LAYER_COLOR: Record<LayerName, string> = { ev: '#0ea5e9', pmr: '#7c3aed', delivery: '#ea580c', street: '#16a34a' };
export const LAYER_MIN_ZOOM = 12;
/** 路边停车：缩放 ≥ 此级别画整条路段（线），低于它只显示点 */
export const STREET_LINE_ZOOM = 15;
/** 选中高亮色：品红，和免费绿/收费橙/待核实灰/定位蓝点都不混淆 */
export const FOCUS_COLOR = '#c026d3';
/** 路边停车线颜色：绿=免费，橙=收费（分段只管一部分的用橙色虚线），灰=待核实 */
export const STREET_COLOR = { free: '#16a34a', paid: '#ea580c', unknown: '#6b7280', infer: '#6b7280' };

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
	features: fs.filter((f) => !f.i).map(({ g, pg, ...props }) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [props.x, props.y] }, properties: (Array.isArray(g) && g.length > 1) || (Array.isArray(pg) && pg.length > 2) ? { ...props, hl: 1 } : props }))
});

/** 路边停车的路段形状（字段 g = [[lon,lat],…]）转线；g 不进 properties，避免体积翻倍 */
export const toLines = (fs: LayerFeature[]) => ({
	type: 'FeatureCollection' as const,
	features: fs
		.filter((f) => Array.isArray(f.g) && (f.g as unknown[]).length > 1)
		.map(({ g, ...props }) => ({ type: 'Feature' as const, geometry: { type: 'LineString' as const, coordinates: g as number[][] }, properties: props }))
});

/** 路边停车面（字段 pg = 外环 [[lon,lat],…]）转多边形 */
export const toPolygons = (fs: LayerFeature[]) => ({
	type: 'FeatureCollection' as const,
	features: fs
		.filter((f) => Array.isArray(f.pg) && (f.pg as unknown[]).length > 2)
		.map(({ pg, g, ...props }) => { const r = pg as number[][]; return { type: 'Feature' as const, geometry: { type: 'Polygon' as const, coordinates: [[...r, r[0]]] }, properties: props }; })
});

/** 市镇级收费区域（文档只写区域/价格、不列街道的市镇）：按市镇外包框匹配，多个命中取面积最小的 */
export type CommuneZones = { n: string; b: [number, number, number, number]; z: { z: string; f: string; p?: string; h?: string; q?: string; e?: string; d?: string }[] };
let zonesP: Promise<CommuneZones[]> | null = null;
export const loadZones = () => (zonesP ??= fetch('/layers/commune_zones.json').then((r) => (r.ok ? r.json() : [])).catch(() => []));
export function zonesAt(all: CommuneZones[], x: number, y: number): CommuneZones | null {
	const hit = all.filter((c) => x >= c.b[0] && x <= c.b[2] && y >= c.b[1] && y <= c.b[3]);
	return hit.sort((a, b) => (a.b[2] - a.b[0]) * (a.b[3] - a.b[1]) - (b.b[2] - b.b[0]) * (b.b[3] - b.b[1]))[0] ?? null;
}

/** 以 [lat,lon] 为中心、半径 r 米的圆（多边形，GeoJSON）；用于规划视图的范围圈 */
export function circlePolygon(c: [number, number], r: number, n = 64) {
	const ring: number[][] = [];
	const dLat = r / 111320, dLon = r / (111320 * Math.cos((c[0] * Math.PI) / 180));
	for (let i = 0; i <= n; i++) { const a = (i / n) * 2 * Math.PI; ring.push([c[1] + dLon * Math.cos(a), c[0] + dLat * Math.sin(a)]); }
	return { type: 'Feature' as const, geometry: { type: 'Polygon' as const, coordinates: [ring] }, properties: {} };
}
/** 圆的外包框 [w,s,e,n] */
export const circleBounds = (c: [number, number], r: number): [number, number, number, number] => {
	const dLat = r / 111320, dLon = r / (111320 * Math.cos((c[0] * Math.PI) / 180));
	return [c[1] - dLon, c[0] - dLat, c[1] + dLon, c[0] + dLat];
};
