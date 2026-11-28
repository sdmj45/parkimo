import { describe, it, expect } from 'vitest';
import { parseHours, hoursSchedule } from './hours';
import { nowStatus, type Place } from './places';

const base = { id: 'x', name: 'x', type: 'garage', lat: 0, lon: 0, confidence: 'high' as const, sources: [] as string[] };

describe('parseHours', () => {
	it('24h / 24', () => expect(parseHours('24h / 24')).toEqual({ always: true }));
	it('07h / 23h', () => expect(parseHours('07h / 23h')).toEqual({ always: false, days: undefined, from: '07:00', to: '23:00' }));
	it('带星期', () => expect(parseHours('7:00–22:00 周一至周六')).toEqual({ always: false, days: [1, 2, 3, 4, 5, 6], from: '07:00', to: '22:00' }));
	it('多段或带"关闭"不解析', () => {
		expect(parseHours('7:00–22:00 周一至周六；周日下午关闭')).toBeNull();
		expect(parseHours('主停车场 8:30–1:30；UGC 影院下 375 位 7:00 起')).toBeNull();
		expect(parseHours('POUR ABONNES')).toBeNull();
		expect(parseHours(null)).toBeNull();
	});
});

describe('nowStatus 与营业时间', () => {
	const p: Place = { ...base, fee: 'paid', hours: '07h / 23h' };
	it('营业时间内沿用收费', () => expect(nowStatus(p, new Date('2026-06-10T10:00:00Z'))).toBe('paid'));
	it('营业时间外为 closed（巴黎时间 01:00）', () => expect(nowStatus(p, new Date('2026-06-10T23:00:00Z'))).toBe('closed'));
	it('24h 不变', () => expect(nowStatus({ ...p, hours: '24h / 24' }, new Date('2026-06-10T23:00:00Z'))).toBe('paid'));
	it('无法解析时不猜测', () => expect(nowStatus({ ...p, hours: 'POUR ABONNES' }, new Date('2026-06-10T23:00:00Z'))).toBe('paid'));
	it('hoursSchedule 24h 为 undefined', () => expect(hoursSchedule('24h / 24', 'paid')).toBeUndefined());
});
