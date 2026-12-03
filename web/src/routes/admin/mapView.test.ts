import { describe, it, expect } from 'vitest';
import { viewFor } from './mapView';

describe('viewFor', () => {
	it('无结果无焦点 → 不动', () => expect(viewFor([], null)).toBeNull());
	it('搜索地址但附近没有路段 → 飞到该地址', () => expect(viewFor([], { lat: 48.85, lon: 2.35, n: 1 })).toEqual({ center: [2.35, 48.85], zoom: 17 }));
	it('有路段 → 框住路段，并包含搜索的地址', () => {
		const v = viewFor([[2.34, 48.86], [2.341, 48.861]], { lat: 48.859, lon: 2.345, n: 1 });
		expect(v).toEqual({ bounds: [[2.34, 48.859], [2.345, 48.861]] });
	});
	it('只有路段无焦点', () => expect(viewFor([[2.3, 48.8]], null)).toEqual({ bounds: [[2.3, 48.8], [2.3, 48.8]] }));
});

import { effectiveFee, feeColor } from './mapView';
describe('effectiveFee', () => {
	it('无修改按原数据；缺失 = 待核实；推断层 = 待核实', () => {
		expect(effectiveFee({ f: 'paid' })).toBe('paid');
		expect(effectiveFee({ f: 'free' })).toBe('free');
		expect(effectiveFee({})).toBe('unknown');
		expect(effectiveFee({ f: 'free', i: 1 })).toBe('unknown');
	});
	it('后台修改优先：待核实→免费、收费→待核实', () => {
		expect(effectiveFee({}, { fee: 'free', status: 'verified' })).toBe('free');
		expect(effectiveFee({ f: 'paid' }, { fee: null, status: 'review' })).toBe('unknown');
		expect(effectiveFee({ f: 'free' }, { fee: 'paid', status: 'verified' })).toBe('paid');
	});
	it('颜色与前台一致', () => expect([feeColor('free'), feeColor('paid'), feeColor('unknown')]).toEqual(['#16a34a', '#ea580c', '#6b7280']));
});
