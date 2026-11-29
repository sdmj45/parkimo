// 导航与街景：只生成跳转链接，不需要任何密钥。
export type NavApp = 'google' | 'apple' | 'waze';
const ll = (lat: number, lon: number) => `${lat.toFixed(6)},${lon.toFixed(6)}`;

export const navUrl = (app: NavApp, lat: number, lon: number): string =>
	app === 'google' ? `https://www.google.com/maps/dir/?api=1&destination=${ll(lat, lon)}&travelmode=driving`
	: app === 'apple' ? `https://maps.apple.com/?daddr=${ll(lat, lon)}&dirflg=d`
	: `https://waze.com/ul?ll=${ll(lat, lon)}&navigate=yes`;

/** Google 街景页面（该坐标附近没有街景时 Google 会自行提示） */
export const streetViewUrl = (lat: number, lon: number): string =>
	`https://www.google.com/maps/@?api=1&map_action=pano&viewpoint=${ll(lat, lon)}`;

/** 按设备选默认导航应用：iPhone/iPad/Mac 用 Apple 地图，其余用 Google 地图 */
export function defaultApp(ua: string = typeof navigator === 'undefined' ? '' : navigator.userAgent, platform = typeof navigator === 'undefined' ? '' : navigator.platform, touchPoints = typeof navigator === 'undefined' ? 0 : navigator.maxTouchPoints): NavApp {
	const ios = /iPhone|iPad|iPod/.test(ua) || (platform === 'MacIntel' && touchPoints > 1); // 新 iPad 的 UA 伪装成 Mac
	return ios ? 'apple' : 'google';
}

export type StreetPhoto = { id: string; url: string; capturedAt?: string };
/** Mapillary：取坐标 ~35 m 内最近的一张照片；没有或出错返回 null（调用方不显示） */
export async function mapillaryPhoto(lat: number, lon: number, token: string, f: typeof fetch = fetch): Promise<StreetPhoto | null> {
	if (!token) return null;
	const d = 0.0003;
	const q = new URLSearchParams({ access_token: token, fields: 'id,thumb_1024_url,captured_at', bbox: `${lon - d},${lat - d},${lon + d},${lat + d}`, limit: '1' });
	try {
		const r = await f(`https://graph.mapillary.com/images?${q}`);
		if (!r.ok) return null;
		const x = ((await r.json()) as { data?: { id: string; thumb_1024_url?: string; captured_at?: number }[] }).data?.[0];
		if (!x?.thumb_1024_url || !/^https:\/\//.test(x.thumb_1024_url)) return null;
		return { id: x.id, url: x.thumb_1024_url, capturedAt: x.captured_at ? new Date(x.captured_at).toISOString().slice(0, 10) : undefined };
	} catch { return null; }
}
