import data from './data/places.json';
import { BBOX } from './config';
import { statusAt, type Schedule, type Status } from './rules';

export type Place = {
	id: string; name: string; type: string; lat: number; lon: number; address?: string | null; commune?: string; dept?: string;
	spaces?: number | null; operator?: string | null; fee: 'free' | 'conditional' | 'paid' | 'unknown';
	freeRule?: string; rateNote?: string | null; rate?: Record<string, number>; hours?: string | null; usage?: string;
	confidence: 'high' | 'medium' | 'low'; sources: string[]; checked?: string; notes?: string | null; geo?: string;
	schedule?: Schedule;
};
export const places = (data as Place[]).filter(
	(p) => p.lat >= BBOX.south && p.lat <= BBOX.north && p.lon >= BBOX.west && p.lon <= BBOX.east
);
export const FEE_COLOR: Record<string, string> = { free: '#16a34a', conditional: '#f59e0b', paid: '#dc2626', unknown: '#6b7280' };

/** 现在的状态：有结构化规则按规则算；否则仅在 fee 为 free/paid 时沿用；其余一律 unknown（不猜测） */
export function nowStatus(p: Place, at: Date = new Date()): Status {
	if (p.schedule) return statusAt(p.schedule, at);
	if (p.fee === 'free') return 'free';
	if (p.fee === 'paid') return 'paid';
	return 'unknown';
}
