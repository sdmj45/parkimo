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
