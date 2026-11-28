// 站名可配置：构建时设置 VITE_SITE_NAME，默认 Parkimo（暂用名）
export const SITE_NAME: string = import.meta.env.VITE_SITE_NAME || 'Parkimo';
// 底图瓦片：设置 VITE_PMTILES_URL 后使用 Protomaps PMTiles；否则用 OSM 栅格瓦片（仅开发用，不适合上线）
export const PMTILES_URL: string = import.meta.env.VITE_PMTILES_URL || '';
export const MAP_CENTER: [number, number] = [2.3522, 48.8566];
// 首版只显示巴黎 + Val-de-Marne（粗略外包框：南, 北, 西, 东）；数据文件保留整个大区
export const BBOX = { south: 48.69, north: 48.91, west: 2.22, east: 2.62 };
// Cloudflare Turnstile 站点密钥（公开值）；未配置时纠错表单显示"即将上线"
export const TURNSTILE_SITEKEY: string = import.meta.env.VITE_TURNSTILE_SITEKEY || '';
// 站点绝对地址（用于 sitemap、canonical、hreflang）；上线后在构建环境设置 VITE_SITE_URL，例如 https://xxx.pages.dev
export const SITE_URL: string = (import.meta.env.VITE_SITE_URL || 'https://parkimo.pages.dev').replace(/\/$/, '');
// Cloudflare Web Analytics token（公开值）；未设置则不加载任何统计脚本
export const CF_ANALYTICS_TOKEN: string = import.meta.env.VITE_CF_ANALYTICS_TOKEN || '';
