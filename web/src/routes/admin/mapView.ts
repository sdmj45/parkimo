// 后台地图镜头：有搜索/定位焦点时，镜头必须包含焦点；没有路段结果时直接飞到焦点（zoom 17）。
export type Focus = { lat: number; lon: number; n: number };
export type View = { bounds: [[number, number], [number, number]] } | { center: [number, number]; zoom: number } | null;

export function viewFor(points: [number, number][], focus: Focus | null): View {
	const all = focus ? [...points, [focus.lon, focus.lat] as [number, number]] : points;
	if (!all.length) return null;
	if (!points.length && focus) return { center: [focus.lon, focus.lat], zoom: 17 };
	const lons = all.map((p) => p[0]), lats = all.map((p) => p[1]);
	return { bounds: [[Math.min(...lons), Math.min(...lats)], [Math.max(...lons), Math.max(...lats)]] };
}

// ---- 街段图层着色（与前台一致：绿=免费，橙=收费，灰=待核实）+ 后台修改即时叠加 ----
export type FeatureOverride = { fee: string | null; status: string };
const COLORS = { free: '#16a34a', paid: '#ea580c', unknown: '#6b7280' };

/** 叠加后台修改后的有效收费状态：paid / free / unknown（待核实） */
export function effectiveFee(f: { f?: unknown; i?: unknown; [k: string]: unknown }, ov?: FeatureOverride | null): 'paid' | 'free' | 'unknown' {
	if (ov) {
		if (ov.status === 'review') return 'unknown';
		if (ov.fee === 'paid' || ov.fee === 'free') return ov.fee;
	}
	if (f.i) return 'unknown';
	return f.f === 'paid' || f.f === 'free' ? f.f : 'unknown';
}
export const feeColor = (fee: 'paid' | 'free' | 'unknown') => COLORS[fee];
