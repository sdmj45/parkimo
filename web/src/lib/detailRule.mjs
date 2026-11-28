// 哪些地点生成静态详情页/城市页：法兰西岛范围内、且不是 OSM 批量导入的点。
// 其余地点只在地图卡片显示（避免超过 Cloudflare Pages 的 20000 文件上限）。
export const IDF_BBOX = { south: 48.10, north: 49.25, west: 1.40, east: 3.56 };

/** @param {{ id: string; lat: number; lon: number }} p */
export const hasDetailPage = (p) =>
	!p.id.startsWith('osm-') && p.lat >= IDF_BBOX.south && p.lat <= IDF_BBOX.north && p.lon >= IDF_BBOX.west && p.lon <= IDF_BBOX.east;
