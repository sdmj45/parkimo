import data from './data/places.json';

export type Place = {
	id: string; name: string; type: string; lat: number; lon: number; address?: string | null; commune?: string; dept?: string;
	spaces?: number | null; operator?: string | null; fee: 'free' | 'conditional' | 'paid' | 'unknown';
	freeRule?: string; rateNote?: string | null; rate?: Record<string, number>; hours?: string | null; usage?: string;
	confidence: 'high' | 'medium' | 'low'; sources: string[]; checked?: string; notes?: string | null; geo?: string;
};
export const places = data as Place[];
export const FEE_COLOR: Record<string, string> = { free: '#16a34a', conditional: '#f59e0b', paid: '#dc2626', unknown: '#6b7280' };
