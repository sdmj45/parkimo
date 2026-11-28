// 停车费用估算：只用已知价目点，价目点之间不插值猜测，给出区间；超出范围返回 null。
import type { Place } from './places';
import type { StreetRule } from './seo';

export type PricePoint = { hours: number; price: number };
export type Estimate = { min: number; max: number; exact: boolean };

/** points 为价目点（含 0 小时=0 € 不必给）。maxHours：该价目表允许的最长停车时长。 */
export function estimate(hours: number, points: PricePoint[], maxHours?: number): Estimate | null {
	const pts = [...points].sort((a, b) => a.hours - b.hours);
	if (!pts.length || hours <= 0) return null;
	if (maxHours !== undefined && hours > maxHours) return null;
	const hit = pts.find((p) => p.hours === hours);
	if (hit) return { min: hit.price, max: hit.price, exact: true };
	const first = pts[0];
	if (hours < first.hours) return { min: 0, max: first.price, exact: false };
	const last = pts[pts.length - 1];
	if (hours > last.hours) return null; // 超过最长价目点，不外推
	const hi = pts.find((p) => p.hours > hours)!;
	const lo = [...pts].reverse().find((p) => p.hours < hours)!;
	return { min: lo.price, max: hi.price, exact: false };
}

export const RATE_H: Record<string, number> = { tarif_30min: 0.5, tarif_1h: 1, tarif_2h: 2, tarif_3h: 3, tarif_4h: 4, tarif_6h: 6, tarif_12h: 12, tarif_24h: 24 };
/** 价目键 → 显示用时长标签（与语言无关） */
export const rateLabel = (k: string) => (RATE_H[k] === undefined ? k : RATE_H[k] < 1 ? `${RATE_H[k] * 60} min` : `${RATE_H[k]} h`);

/** 停车场价目点（来自 rate 字段） */
export function placePoints(p: Pick<Place, 'rate'>): PricePoint[] {
	return Object.entries(p.rate ?? {}).filter(([k, v]) => RATE_H[k] && typeof v === 'number').map(([k, v]) => ({ hours: RATE_H[k], price: v as number }));
}

/** 巴黎等路边访客价目点（按分区） */
export function streetPoints(table: Record<string, number>): PricePoint[] {
	return Object.entries(table).map(([h, v]) => ({ hours: Number(h), price: v }));
}

export const DURATIONS = [0.5, 1, 1.5, 2, 3, 4, 6, 12, 24];
export type { StreetRule };
