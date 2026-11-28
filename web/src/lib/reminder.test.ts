import { describe, it, expect, beforeEach } from 'vitest';
const store = new Map<string, string>();
(globalThis as any).localStorage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) };
import { addReminder, dueNow, dueAt, markFired, reminders, removeReminder } from './reminder';

beforeEach(() => store.clear());
const T0 = 1_800_000_000_000;
describe('停车到期提醒', () => {
	it('拒绝过去的时间和非法提前量', () => {
		expect(addReminder('x', T0 - 1, 15, T0)).toBeNull();
		expect(addReminder('x', T0 + 3_600_000, 7, T0)).toBeNull();
		expect(addReminder('x', NaN, 15, T0)).toBeNull();
	});
	it('提前量到点才算到期，只提醒一次', () => {
		const r = addReminder('Invalides', T0 + 60 * 60_000, 15, T0)!;
		expect(dueAt(r)).toBe(T0 + 45 * 60_000);
		expect(dueNow(T0 + 44 * 60_000)).toHaveLength(0);
		expect(dueNow(T0 + 45 * 60_000)).toHaveLength(1);
		markFired(r.id);
		expect(dueNow(T0 + 59 * 60_000)).toHaveLength(0);
	});
	it('重新打开时补发已过点的提醒', () => {
		addReminder('A', T0 + 20 * 60_000, 10, T0);
		expect(dueNow(T0 + 25 * 60_000)).toHaveLength(1);
	});
	it('删除与损坏数据', () => {
		const r = addReminder('A', T0 + 3_600_000, 5, T0)!;
		removeReminder(r.id);
		expect(reminders()).toEqual([]);
		store.set('parkimo:reminders', 'not json');
		expect(reminders()).toEqual([]);
	});
});
