// 「现在是否免费」规则引擎。时区固定 Europe/Paris，自动处理夏令时、法国法定节假日、跨夜时段。
// 规则按顺序匹配，第一条命中者生效；都不命中则用 default；仍无则 unknown（绝不猜测）。

export type Status = 'free' | 'paid' | 'closed' | 'unknown';

export type Rule = {
	/** ISO 星期，1=周一 … 7=周日；省略表示每天 */
	days?: number[];
	/** "HH:MM"；省略表示全天。to <= from 表示跨夜（到次日 to） */
	from?: string;
	to?: string;
	/** 对法定节假日的处理：only=仅节假日，exclude=节假日不适用，缺省=不区分 */
	holiday?: 'only' | 'exclude';
	/** 月份限定（1–12） */
	months?: number[];
	status: Status;
};

export type Schedule = {
	rules: Rule[];
	default?: Status;
	/** 额外的全天特殊日期（含两端），格式 YYYY-MM-DD */
	special?: { from: string; to: string; status: Status }[];
};

export const TZ = 'Europe/Paris';

const fmt = new Intl.DateTimeFormat('en-GB', {
	timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', weekday: 'short'
});
const WD: Record<string, number> = { Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6, Sun: 7 };

export type Local = { y: number; m: number; d: number; min: number; wd: number };

export function localParts(date: Date): Local {
	const o: Record<string, string> = {};
	for (const p of fmt.formatToParts(date)) o[p.type] = p.value;
	return { y: +o.year, m: +o.month, d: +o.day, min: +o.hour * 60 + +o.minute, wd: WD[o.weekday] };
}

const iso = (y: number, m: number, d: number) => `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;

function easter(y: number): Date {
	// Meeus/Jones/Butcher 算法
	const a = y % 19, b = Math.floor(y / 100), c = y % 100, d = Math.floor(b / 4), e = b % 4;
	const f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3);
	const h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4;
	const l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
	const month = Math.floor((h + l - 7 * m + 114) / 31), day = ((h + l - 7 * m + 114) % 31) + 1;
	return new Date(Date.UTC(y, month - 1, day));
}

const holidayCache = new Map<number, Set<string>>();
/** 法国本土法定节假日（11 个） */
export function holidays(y: number): Set<string> {
	let s = holidayCache.get(y);
	if (s) return s;
	s = new Set([iso(y, 1, 1), iso(y, 5, 1), iso(y, 5, 8), iso(y, 7, 14), iso(y, 8, 15), iso(y, 11, 1), iso(y, 11, 11), iso(y, 12, 25)]);
	const e = easter(y);
	for (const off of [1, 39, 50]) {
		const t = new Date(e.getTime() + off * 86400000);
		s.add(iso(t.getUTCFullYear(), t.getUTCMonth() + 1, t.getUTCDate()));
	}
	holidayCache.set(y, s);
	return s;
}

export const isHoliday = (y: number, m: number, d: number) => holidays(y).has(iso(y, m, d));

const toMin = (s: string) => {
	const [h, m] = s.split(':').map(Number);
	return h * 60 + m;
};

function prevDay(l: Local): Local {
	const t = new Date(Date.UTC(l.y, l.m - 1, l.d - 1));
	return { y: t.getUTCFullYear(), m: t.getUTCMonth() + 1, d: t.getUTCDate(), min: l.min, wd: l.wd === 1 ? 7 : l.wd - 1 };
}

function dayMatches(r: Rule, l: Local): boolean {
	if (r.days && !r.days.includes(l.wd)) return false;
	if (r.months && !r.months.includes(l.m)) return false;
	const h = isHoliday(l.y, l.m, l.d);
	if (r.holiday === 'only' && !h) return false;
	if (r.holiday === 'exclude' && h) return false;
	return true;
}

function ruleHits(r: Rule, l: Local): boolean {
	const from = r.from ? toMin(r.from) : 0;
	const to = r.to ? toMin(r.to) : 1440;
	if (from < to) return dayMatches(r, l) && l.min >= from && l.min < to;
	// 跨夜：当天 from..24:00，或前一天开始的 0:00..to
	if (dayMatches(r, l) && l.min >= from) return true;
	return l.min < to && dayMatches(r, prevDay(l));
}

export function statusAtLocal(s: Schedule, l: Local): Status {
	const key = iso(l.y, l.m, l.d);
	for (const sp of s.special ?? []) if (key >= sp.from && key <= sp.to) return sp.status;
	for (const r of s.rules) if (ruleHits(r, l)) return r.status;
	return s.default ?? 'unknown';
}

export const statusAt = (s: Schedule, date: Date): Status => statusAtLocal(s, localParts(date));

/** 向后扫描（按分钟）找到下一次状态变化，最多 8 天；找不到返回 null */
export function nextChange(s: Schedule, from: Date): { at: Date; status: Status } | null {
	const cur = statusAt(s, from);
	const step = 60000;
	for (let t = from.getTime() + step; t <= from.getTime() + 8 * 86400000; t += step) {
		const st = statusAt(s, new Date(t));
		if (st !== cur) return { at: new Date(t), status: st };
	}
	return null;
}
