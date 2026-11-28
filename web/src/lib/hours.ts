// 把停车场的自由文本营业时间解析为结构化规则。解析不了就返回 null（绝不猜测）。
import type { Rule, Schedule, Status } from './rules';

const DAYS: Record<string, number> = {
	lun: 1, mon: 1, 周一: 1, mar: 2, tue: 2, 周二: 2, mer: 3, wed: 3, 周三: 3, jeu: 4, thu: 4, 周四: 4,
	ven: 5, fri: 5, 周五: 5, sam: 6, sat: 6, 周六: 6, dim: 7, sun: 7, 周日: 7
};
const DAY_RE = '(?:lun|mar|mer|jeu|ven|sam|dim|mon|tue|wed|thu|fri|sat|sun|周[一二三四五六日])';

const hhmm = (h: string, m?: string) => `${h.padStart(2, '0')}:${(m ?? '00').padStart(2, '0')}`;

export type ParsedHours = { always: true } | { always: false; days?: number[]; from: string; to: string };

/** 支持："24h / 24"、"07h / 23h"、"8:00–22:00"、"8h-22h"，后可跟星期范围（"周一至周六"、"lun-sam"）。 */
export function parseHours(text: string | null | undefined): ParsedHours | null {
	if (!text) return null;
	const t = text.trim().toLowerCase();
	if (/^24\s*h?\s*\/\s*24(\s*h)?$/.test(t) || /^24\s*h\s*\/\s*7/.test(t)) return { always: true };
	// 只接受单一时间段加可选星期范围，其余（多段、"关闭"、"起"等）一律不解析
	if (/[；;,]|关闭|起|fermé|ferme|sauf/.test(t)) return null;
	const m = t.match(/^(\d{1,2})(?:h|:)(\d{2})?\s*(?:\/|-|–|—|à|a)\s*(\d{1,2})(?:h|:)(\d{2})?(?:\s+(.+))?$/);
	if (!m) return null;
	const [h1, m1, h2, m2, rest] = [m[1], m[2], m[3], m[4], m[5]];
	if (+h1 > 24 || +h2 > 24) return null;
	let days: number[] | undefined;
	if (rest) {
		const r = rest.match(new RegExp(`^(${DAY_RE})\\s*(?:至|-|–|à|to)\\s*(${DAY_RE})$`));
		if (!r) return null;
		const a = DAYS[r[1]], b = DAYS[r[2]];
		if (!a || !b || a > b) return null;
		days = Array.from({ length: b - a + 1 }, (_, i) => a + i);
	}
	return { always: false, days, from: hhmm(h1, m1), to: h2 === '24' ? '24:00' : hhmm(h2, m2) };
}

/** 营业时间 → Schedule：营业时段沿用 base 状态，其余为 closed。24 小时营业返回 undefined（不改变状态）。 */
export function hoursSchedule(text: string | null | undefined, base: Status): Schedule | undefined {
	const p = parseHours(text);
	if (!p || p.always) return undefined;
	const rule: Rule = { from: p.from, to: p.to === '24:00' ? '00:00' : p.to, days: p.days, status: base };
	if (p.to === '24:00') rule.to = undefined;
	if (!p.days && p.from === p.to) return undefined;
	return { rules: [rule], default: 'closed' };
}
