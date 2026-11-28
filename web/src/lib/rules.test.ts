import { describe, it, expect } from 'vitest';
import { statusAt, holidays, nextChange, type Schedule } from './rules';

// 巴黎式路边规则：周一至周六 9–20 收费，周日和节假日免费
const street: Schedule = {
	rules: [
		{ holiday: 'only', status: 'free' },
		{ days: [1, 2, 3, 4, 5, 6], from: '09:00', to: '20:00', status: 'paid' }
	],
	default: 'free'
};
// 夜间收费跨夜 20:00–次日 08:00
const night: Schedule = { rules: [{ from: '20:00', to: '08:00', status: 'paid' }], default: 'free' };
const d = (s: string) => new Date(s);

describe('rules', () => {
	it('法国节假日含复活节系', () => {
		const h = holidays(2026);
		expect(h.has('2026-04-06')).toBe(true); // 复活节星期一
		expect(h.has('2026-05-14')).toBe(true); // 耶稣升天
		expect(h.has('2026-05-25')).toBe(true); // 圣灵降临节星期一
		expect(h.has('2026-07-14')).toBe(true);
		expect(h.size).toBe(11);
	});
	it('工作日时段（冬令时 UTC+1）', () => {
		expect(statusAt(street, d('2026-11-26T08:30:00Z'))).toBe('paid'); // 周四 09:30 巴黎
		expect(statusAt(street, d('2026-11-26T07:30:00Z'))).toBe('free'); // 08:30
		expect(statusAt(street, d('2026-11-26T19:00:00Z'))).toBe('free'); // 20:00 整
	});
	it('夏令时 UTC+2', () => {
		expect(statusAt(street, d('2026-07-09T07:30:00Z'))).toBe('paid'); // 周四 09:30
		expect(statusAt(street, d('2026-07-09T06:30:00Z'))).toBe('free'); // 08:30
	});
	it('周日与节假日免费', () => {
		expect(statusAt(street, d('2026-11-29T10:00:00Z'))).toBe('free'); // 周日
		expect(statusAt(street, d('2026-07-14T10:00:00Z'))).toBe('free'); // 周二，国庆
	});
	it('跨夜时段', () => {
		expect(statusAt(night, d('2026-11-26T21:00:00Z'))).toBe('paid'); // 22:00
		expect(statusAt(night, d('2026-11-27T05:00:00Z'))).toBe('paid'); // 次日 06:00
		expect(statusAt(night, d('2026-11-27T08:00:00Z'))).toBe('free'); // 09:00
	});
	it('夏令时切换日（2026-03-29）', () => {
		expect(statusAt(night, d('2026-03-29T05:30:00Z'))).toBe('paid'); // 07:30 巴黎
		expect(statusAt(night, d('2026-03-29T06:30:00Z'))).toBe('free'); // 08:30
	});
	it('无规则时 unknown，不猜测', () => {
		expect(statusAt({ rules: [] }, new Date())).toBe('unknown');
	});
	it('special 日期范围优先', () => {
		const s: Schedule = { ...street, special: [{ from: '2026-08-01', to: '2026-08-31', status: 'free' }] };
		expect(statusAt(s, d('2026-08-12T10:00:00Z'))).toBe('free');
	});
	it('下一次变化', () => {
		const c = nextChange(street, d('2026-11-26T07:30:00Z'))!; // 08:30 巴黎免费 → 09:00 收费
		expect(c.status).toBe('paid');
		expect(c.at.toISOString()).toBe('2026-11-26T08:00:00.000Z');
	});
});
