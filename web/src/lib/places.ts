import { statusAt, type Schedule, type Status } from './rules';
import { hoursSchedule } from './hours';

export type Place = {
	id: string; name: string; type: string; lat: number; lon: number; address?: string | null; commune?: string; dept?: string;
	spaces?: number | null; operator?: string | null; fee: 'free' | 'conditional' | 'paid' | 'unknown';
	freeRule?: string; rateNote?: string | null; rate?: Record<string, number>; hours?: string | null; usage?: string;
	confidence: 'high' | 'medium' | 'low'; sources: string[]; checked?: string; notes?: string | null; geo?: string;
	schedule?: Schedule;
	/** 构建时标记：没有静态详情页 */
	nd?: boolean;
};
export const FEE_COLOR: Record<string, string> = { free: '#15803d', conditional: '#b45309', paid: '#dc2626', unknown: '#6b7280' };

/** 现在的状态：有结构化规则按规则算；否则仅在 fee 为 free/paid 时沿用；其余一律 unknown（不猜测） */
export function nowStatus(p: Place, at: Date = new Date()): Status {
	if (p.schedule) return statusAt(p.schedule, at);
	const base: Status = p.fee === 'free' ? 'free' : p.fee === 'paid' ? 'paid' : 'unknown';
	// 营业时间能解析时，营业时间外为 closed；不能解析则沿用 fee
	const hs = hoursSchedule(p.hours, base);
	return hs ? statusAt(hs, at) : base;
}
