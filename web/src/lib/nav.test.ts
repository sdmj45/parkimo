import { describe, it, expect } from 'vitest';
import { navUrl, streetViewUrl, defaultApp, mapillaryPhoto } from './nav';

describe('导航链接', () => {
	it('三种应用的链接带目的地', () => {
		expect(navUrl('google', 48.85, 2.35)).toBe('https://www.google.com/maps/dir/?api=1&destination=48.850000,2.350000&travelmode=driving');
		expect(navUrl('apple', 48.85, 2.35)).toContain('daddr=48.850000,2.350000');
		expect(navUrl('waze', 48.85, 2.35)).toBe('https://waze.com/ul?ll=48.850000,2.350000&navigate=yes');
		expect(streetViewUrl(48.85, 2.35)).toContain('viewpoint=48.850000,2.350000');
	});
	it('按设备选默认应用', () => {
		expect(defaultApp('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)', 'iPhone', 5)).toBe('apple');
		expect(defaultApp('Mozilla/5.0 (Macintosh)', 'MacIntel', 5)).toBe('apple'); // iPadOS
		expect(defaultApp('Mozilla/5.0 (Linux; Android 14)', 'Linux armv8l', 5)).toBe('google');
		expect(defaultApp('Mozilla/5.0 (Macintosh)', 'MacIntel', 0)).toBe('google');
	});
});
describe('Mapillary', () => {
	const ok = (data: unknown, status = 200) => (async () => new Response(JSON.stringify(data), { status })) as unknown as typeof fetch;
	it('没有 token 不请求', async () => { expect(await mapillaryPhoto(1, 1, '', (() => { throw new Error('x'); }) as never)).toBeNull(); });
	it('有照片返回，没有/出错返回 null', async () => {
		expect(await mapillaryPhoto(48, 2, 't', ok({ data: [{ id: '1', thumb_1024_url: 'https://x/y.jpg', captured_at: 1700000000000 }] }))).toEqual({ id: '1', url: 'https://x/y.jpg', capturedAt: '2023-11-14' });
		expect(await mapillaryPhoto(48, 2, 't', ok({ data: [] }))).toBeNull();
		expect(await mapillaryPhoto(48, 2, 't', ok({}, 500))).toBeNull();
		expect(await mapillaryPhoto(48, 2, 't', ok({ data: [{ id: '1', thumb_1024_url: 'http://x/y.jpg' }] }))).toBeNull();
		expect(await mapillaryPhoto(48, 2, 't', (async () => { throw new Error('net'); }) as never)).toBeNull();
	});
});
