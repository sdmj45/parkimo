// 地图上的停车图标与聚合：与具体数据源无关，点（places）和以后的路边线段（street）都从这里取样式。
// 约定见 docs/map-icons.md。仅在浏览器里使用（drawIcon 需要 canvas）。
import type * as maplibregl from 'maplibre-gl';
import type { MapMouseEvent } from 'maplibre-gl';
import { FEE_COLOR } from './places';

/** 图标种类：地下/多层停车库、露天停车场、换乘停车场 P+R、商场/超市、路边 */
export const KINDS = ['garage', 'surface', 'pr', 'shop', 'street'] as const;
export type Kind = (typeof KINDS)[number];
export const FEES = ['free', 'conditional', 'paid', 'unknown'] as const;
export type Fee = (typeof FEES)[number];

/** 数据里的 type 字段 → 图标种类（未知类型按露天停车场处理，不猜测） */
export function kindOf(type: string | undefined): Kind {
	switch (type) {
		case 'garage': return 'garage';
		case 'park_ride': return 'pr';
		case 'mall': case 'supermarket': return 'shop';
		case 'street': return 'street';
		default: return 'surface';
	}
}
export const feeOf = (fee: string | undefined): Fee => ((FEES as readonly string[]).includes(fee ?? '') ? (fee as Fee) : 'unknown');
export const iconId = (kind: Kind, fee: Fee) => `p-${kind}-${fee}`;

/** maplibre 表达式：按要素的 kind、fee 属性取图标 */
export const ICON_IMAGE_EXPR = ['concat', 'p-', ['get', 'kind'], '-', ['get', 'fee']] as unknown as maplibregl.ExpressionSpecification;
/** maplibre 表达式：按要素的 fee 属性取颜色（线段、圆点等通用） */
export const feeColorExpr = (prop = 'fee'): maplibregl.ExpressionSpecification =>
	['match', ['get', prop], 'free', FEE_COLOR.free, 'conditional', FEE_COLOR.conditional, 'paid', FEE_COLOR.paid, FEE_COLOR.unknown] as unknown as maplibregl.ExpressionSpecification;

const CLUSTER_COLOR = '#1d4ed8';
const SIZE = 30; // CSS 像素；画布按 pixelRatio 放大保证清晰

/** 画一个图标（白色描边 + 阴影）。street 为白底、彩色描边和字母，以示区别于点状停车场。 */
export function drawIcon(kind: Kind, color: string, ratio = 2): ImageData {
	const s = SIZE * ratio, c = document.createElement('canvas');
	c.width = c.height = s;
	const g = c.getContext('2d')!;
	g.scale(ratio, ratio);
	const m = SIZE / 2, r = SIZE / 2 - 3;
	g.shadowColor = 'rgb(0 0 0 / 0.35)'; g.shadowBlur = 3; g.shadowOffsetY = 1;
	g.beginPath();
	if (kind === 'surface' || kind === 'street') g.arc(m, m, r, 0, Math.PI * 2);
	else if (kind === 'garage') g.roundRect(m - r, m - r, r * 2, r * 2, 5);
	else if (kind === 'pr') g.roundRect(m - r - 1, m - r + 3, r * 2 + 2, r * 2 - 6, 7);
	else { const d = r * 1.18; g.moveTo(m, m - d); g.lineTo(m + d, m); g.lineTo(m, m + d); g.lineTo(m - d, m); g.closePath(); }
	g.fillStyle = kind === 'street' ? '#fff' : color;
	g.fill();
	g.shadowColor = 'transparent';
	g.lineWidth = kind === 'street' ? 2.5 : 2;
	g.strokeStyle = kind === 'street' ? color : '#fff';
	g.stroke();
	g.fillStyle = kind === 'street' ? color : '#fff';
	g.textAlign = 'center'; g.textBaseline = 'middle';
	g.font = kind === 'pr' ? 'bold 11px system-ui, sans-serif' : 'bold 16px system-ui, sans-serif';
	g.fillText(kind === 'pr' ? 'P+R' : 'P', m, m + 1);
	if (kind === 'garage') { g.fillRect(m - 5, m + 7, 10, 1.6); } // 下方横线：地下/有顶
	return g.getImageData(0, 0, s, s);
}

/** 注册全部 kind × fee 图标（地图 load 之后调用一次） */
export function addParkingIcons(map: maplibregl.Map, ratio = 2) {
	for (const k of KINDS) for (const f of FEES) {
		const id = iconId(k, f);
		if (!map.hasImage(id)) map.addImage(id, drawIcon(k, FEE_COLOR[f], ratio), { pixelRatio: ratio });
	}
}

/**
 * 在 GeoJSON 数据源上添加：聚合圆、聚合数字、选中光圈、图标层。
 * 数据源需 `cluster: true`，要素需带 id、kind、fee 属性。图层 id：`${src}-clusters`、`${src}-count`、`${src}-selected`、`${src}`（图标）。
 */
export function addPlaceLayers(map: maplibregl.Map, src: string, selectedId: string | null = null) {
	map.addLayer({ id: `${src}-clusters`, type: 'circle', source: src, filter: ['has', 'point_count'],
		paint: { 'circle-color': CLUSTER_COLOR, 'circle-opacity': 0.9, 'circle-stroke-width': 3, 'circle-stroke-color': '#fff',
			'circle-radius': ['step', ['get', 'point_count'], 14, 10, 18, 50, 22, 200, 27] } });
	map.addLayer({ id: `${src}-count`, type: 'symbol', source: src, filter: ['has', 'point_count'],
		layout: { 'text-field': ['get', 'point_count_abbreviated'], 'text-font': ['Noto Sans Regular'], 'text-size': 12, 'text-allow-overlap': true },
		paint: { 'text-color': '#fff' } });
	map.addLayer({ id: `${src}-selected`, type: 'circle', source: src, filter: ['==', ['get', 'id'], selectedId ?? ''],
		paint: { 'circle-radius': 20, 'circle-color': CLUSTER_COLOR, 'circle-opacity': 0.25, 'circle-stroke-width': 2, 'circle-stroke-color': CLUSTER_COLOR } });
	map.addLayer({ id: src, type: 'symbol', source: src, filter: ['!', ['has', 'point_count']],
		layout: { 'icon-image': ICON_IMAGE_EXPR, 'icon-allow-overlap': true, 'icon-size': ['interpolate', ['linear'], ['zoom'], 10, 0.7, 15, 1] } });
}
export function setSelected(map: maplibregl.Map, src: string, id: string | null) {
	if (map.getLayer(`${src}-selected`)) map.setFilter(`${src}-selected`, ['==', ['get', 'id'], id ?? '']);
}
/** 点击聚合圆：放大到刚好拆开 */
export function bindClusterZoom(map: maplibregl.Map, src: string) {
	map.on('click', `${src}-clusters`, async (e: MapMouseEvent) => {
		const f = map.queryRenderedFeatures(e.point, { layers: [`${src}-clusters`] })[0];
		if (!f) return;
		const zoom = await (map.getSource(src) as maplibregl.GeoJSONSource).getClusterExpansionZoom(f.properties!.cluster_id);
		map.easeTo({ center: (f.geometry as unknown as { coordinates: [number, number] }).coordinates, zoom });
	});
	map.on('mouseenter', `${src}-clusters`, () => (map.getCanvas().style.cursor = 'pointer'));
	map.on('mouseleave', `${src}-clusters`, () => (map.getCanvas().style.cursor = ''));
}
