// 站名可配置：构建时设置 VITE_SITE_NAME，默认 Parkimo（暂用名）
export const SITE_NAME: string = import.meta.env.VITE_SITE_NAME || 'Parkimo';
// 底图瓦片：设置 VITE_PMTILES_URL 后使用 Protomaps PMTiles；否则用 OSM 栅格瓦片（仅开发用，不适合上线）
export const PMTILES_URL: string = import.meta.env.VITE_PMTILES_URL || '';
export const MAP_CENTER: [number, number] = [2.3522, 48.8566];
