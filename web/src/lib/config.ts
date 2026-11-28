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
// 底图瓦片：设置 VITE_PMTILES_URL 后使用 Protomaps PMTiles；否则用 OSM 栅格瓦片（仅开发用，不适合上线）
export const PMTILES_URL: string = import.meta.env.VITE_PMTILES_URL || '';
export const MAP_CENTER: [number, number] = [2.3522, 48.8566];
// 显示范围：整个法兰西岛大区（粗略外包框：南, 北, 西, 东）；与 scripts/*.py 的 BBOX 保持一致
export const BBOX = { south: 48.10, north: 49.25, west: 1.40, east: 3.56 };
// Cloudflare Turnstile 站点密钥（公开值）；未配置时纠错表单显示"即将上线"
export const TURNSTILE_SITEKEY: string = import.meta.env.VITE_TURNSTILE_SITEKEY || '';
// 站点绝对地址（用于 sitemap、canonical、hreflang）；上线后在构建环境设置 VITE_SITE_URL，例如 https://xxx.pages.dev
export const SITE_URL: string = (import.meta.env.VITE_SITE_URL || 'https://parkimo.pages.dev').replace(/\/$/, '');
// Cloudflare Web Analytics token（公开值）；未设置则不加载任何统计脚本
export const CF_ANALYTICS_TOKEN: string = import.meta.env.VITE_CF_ANALYTICS_TOKEN || '';
