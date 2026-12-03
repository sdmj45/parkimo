import { describe, it, expect } from 'vitest';
import { isLiveLayer } from './swRouting';

describe('isLiveLayer', () => {
	it('图层数据网络优先', () => {
		expect(isLiveLayer('/layers/index.json')).toBe(true);
		expect(isLiveLayer('/layers/street/28_966.json')).toBe(true);
		expect(isLiveLayer('/layers/commune_zones.json')).toBe(true);
	});
	it('其他静态文件不受影响', () => {
		expect(isLiveLayer('/places/index.json')).toBe(false);
		expect(isLiveLayer('/icon.svg')).toBe(false);
		expect(isLiveLayer('/fr/layers')).toBe(false);
	});
});
