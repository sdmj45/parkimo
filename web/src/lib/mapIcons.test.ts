import { describe, it, expect } from 'vitest';
import { kindOf, feeOf, iconId, KINDS, FEES } from './mapIcons';

describe('地图图标映射', () => {
	it('type → kind', () => {
		expect(kindOf('garage')).toBe('garage');
		expect(kindOf('park_ride')).toBe('pr');
		expect(kindOf('mall')).toBe('shop');
		expect(kindOf('supermarket')).toBe('shop');
		expect(kindOf('street')).toBe('street');
		expect(['other', 'municipal', undefined, 'xyz'].map(kindOf)).toEqual(['surface', 'surface', 'surface', 'surface']);
	});
	it('fee 不合法时按 unknown，不猜测', () => {
		expect(feeOf('free')).toBe('free');
		expect(feeOf('???')).toBe('unknown');
		expect(feeOf(undefined)).toBe('unknown');
	});
	it('图标 id 唯一', () => {
		const ids = KINDS.flatMap((k) => FEES.map((f) => iconId(k, f)));
		expect(new Set(ids).size).toBe(KINDS.length * FEES.length);
	});
});
