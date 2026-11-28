import { describe, it, expect } from 'vitest';
import { hasMetadata } from './image';

describe('hasMetadata', () => {
	it('JPEG：APP0 通过，APP1 拒绝', () => {
		expect(hasMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xda]), 'jpg')).toBe(false);
		expect(hasMetadata(new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0, 4, 0, 0, 0xff, 0xda]), 'jpg')).toBe(true);
	});
	const png = (type: string) => { const t = [...type].map((c) => c.charCodeAt(0)); return new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0, ...t, 0, 0, 0, 0]); };
	it('PNG：eXIf 拒绝，IHDR 通过', () => { expect(hasMetadata(png('eXIf'), 'png')).toBe(true); expect(hasMetadata(png('IDAT'), 'png')).toBe(false); });
	const webp = (type: string) => { const t = [...type].map((c) => c.charCodeAt(0)); return new Uint8Array([0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50, ...t, 0, 0, 0, 0]); };
	it('WebP：EXIF 拒绝，VP8 通过', () => { expect(hasMetadata(webp('EXIF'), 'webp')).toBe(true); expect(hasMetadata(webp('VP8 '), 'webp')).toBe(false); });
});
