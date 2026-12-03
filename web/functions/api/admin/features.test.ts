import { describe, it, expect } from 'vitest';
import { cleanFeaturePatch } from './features';

describe('cleanFeaturePatch', () => {
	it('收费 / 免费 → verified', () => {
		expect(cleanFeaturePatch({ id: 'st-way-123', fee: 'paid' })).toEqual({ id: 'st-way-123', fee: 'paid', status: 'verified' });
		expect(cleanFeaturePatch({ id: 'pst-3cdd4c9d', fee: 'free' })).toEqual({ id: 'pst-3cdd4c9d', fee: 'free', status: 'verified' });
	});
	it('待核实 → review，fee 清空', () => expect(cleanFeaturePatch({ id: 'zn-versailles-0-0', status: 'review' })).toEqual({ id: 'zn-versailles-0-0', fee: null, status: 'review' }));
	it('撤销', () => expect(cleanFeaturePatch({ id: 'pl-5-0', revert: true })).toEqual({ id: 'pl-5-0', revert: true }));
	it('非法 id / 非法值被拒', () => {
		expect(cleanFeaturePatch({ id: 'x; DROP', fee: 'paid' })).toBeNull();
		expect(cleanFeaturePatch({ id: 'st-way-1', fee: 'maybe' })).toBeNull();
		expect(cleanFeaturePatch({ id: 'st-way-1' })).toBeNull();
	});
});
