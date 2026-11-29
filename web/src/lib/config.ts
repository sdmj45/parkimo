// 站名 = 主品牌 + 用途：构建时设置 VITE_BRAND_NAME（默认为空）。
// 未设置品牌时显示 Stationnement / Parking / 停车；设置后显示 "<品牌> Stationnement / <品牌> Parking / <品牌> 停车"。
export const BRAND: string = (import.meta.env.VITE_BRAND_NAME || '').trim();
const USE = { fr: 'Stationnement', en: 'Parking', zh: '停车' } as const;
export const siteName = (lang: string = 'en'): string => {
	const use = USE[lang as keyof typeof USE] ?? USE.en;
	return BRAND ? `${BRAND} ${use}` : use;
};
/** 与语言无关的场合（llms.txt、数据署名）使用英文名 */
export const SITE_NAME: string = siteName('en');
// 底图：默认用 OpenFreeMap（基于 OpenStreetMap，免费、无需密钥、无流量限制）的 Liberty 风格；
// 可用 VITE_BASEMAP_STYLE_URL 换成它的其他风格（bright、positron）；设置 VITE_PMTILES_URL 则改用自托管 Protomaps PMTiles。
export const PMTILES_URL: string = import.meta.env.VITE_PMTILES_URL || '';
export const BASEMAP_STYLE_URL: string = import.meta.env.VITE_BASEMAP_STYLE_URL || 'https://tiles.openfreemap.org/styles/liberty';
export const MAP_CENTER: [number, number] = [2.3522, 48.8566];
// 显示范围：法国本土（粗略外包框：南, 北, 西, 东）；与 scripts/*.py 的 BBOX 保持一致
export const BBOX = { south: 41.2, north: 51.2, west: -5.6, east: 9.8 };
// Cloudflare Turnstile 站点密钥（公开值）；未配置时纠错表单显示"即将上线"
export const TURNSTILE_SITEKEY: string = import.meta.env.VITE_TURNSTILE_SITEKEY || '';
// 站点绝对地址（用于 sitemap、canonical、hreflang）；上线后在构建环境设置 VITE_SITE_URL，例如 https://xxx.pages.dev
export const SITE_URL: string = (import.meta.env.VITE_SITE_URL || 'https://parking.pages.dev').replace(/\/$/, '');
// Cloudflare Web Analytics token（公开值）；未设置则不加载任何统计脚本
export const CF_ANALYTICS_TOKEN: string = import.meta.env.VITE_CF_ANALYTICS_TOKEN || '';
// Mapillary 街景照片（详情页嵌入）：免费 client token（公开值）；未设置则不显示照片，只保留 Google 街景链接
export const MAPILLARY_TOKEN: string = import.meta.env.VITE_MAPILLARY_TOKEN || '';
