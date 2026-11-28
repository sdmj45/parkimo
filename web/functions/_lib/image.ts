// 图片校验：只认文件头（魔数），不信客户端给的类型；限制大小。
export const MAX_BYTES = 3 * 1024 * 1024;
export const TYPES = { jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;
export type Ext = keyof typeof TYPES;

export function sniff(b: Uint8Array): Ext | null {
	if (b.length >= 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
	if (b.length >= 8 && [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a].every((v, i) => b[i] === v)) return 'png';
	if (b.length >= 12 && String.fromCharCode(...b.slice(0, 4)) === 'RIFF' && String.fromCharCode(...b.slice(8, 12)) === 'WEBP') return 'webp';
	return null;
}

// 元数据检查：上传的图片不得带 EXIF/XMP/IPTC（可能含 GPS 位置）。客户端会用 canvas 重新编码去掉它们，服务端再校验一次，带元数据的直接拒绝。
export function hasMetadata(b: Uint8Array, ext: Ext): boolean {
	const ascii = (s: number, n: number) => String.fromCharCode(...b.slice(s, s + n));
	if (ext === 'jpg') {
		let i = 2;
		while (i + 4 <= b.length && b[i] === 0xff) {
			const m = b[i + 1];
			if (m === 0xff) { i++; continue; }
			if (m === 0xda || m === 0xd9) break; // 图像数据开始
			const len = (b[i + 2] << 8) | b[i + 3];
			if (m === 0xe1 || m === 0xed) return true; // APP1（Exif/XMP）、APP13（IPTC）
			i += 2 + len;
		}
		return false;
	}
	if (ext === 'png') {
		let i = 8;
		while (i + 8 <= b.length) {
			const len = ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;
			const type = ascii(i + 4, 4);
			if (type === 'eXIf' || type === 'iTXt' || type === 'tEXt' || type === 'zTXt') return true;
			if (type === 'IDAT') break;
			i += 12 + len;
		}
		return false;
	}
	let i = 12; // webp
	while (i + 8 <= b.length) {
		const type = ascii(i, 4);
		const len = (b[i + 4] | (b[i + 5] << 8) | (b[i + 6] << 16) | (b[i + 7] << 24)) >>> 0;
		if (type === 'EXIF' || type === 'XMP ') return true;
		i += 8 + len + (len & 1);
	}
	return false;
}
