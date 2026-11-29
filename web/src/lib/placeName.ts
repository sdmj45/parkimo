import { t, type Lang } from './i18n';
import type { Place } from './places';

const TYPES = ['garage', 'park_ride', 'mall', 'supermarket', 'municipal', 'other'];

/** 列表/卡片用的名称：没有名字（或只叫 "Parking"）时用「类型 · 地址/市镇」，能区分每一项 */
export function placeTitle(p: Pick<Place, 'name' | 'type' | 'address' | 'commune'>, lang: Lang, street?: string | null): string {
	const n = (p.name ?? '').trim();
	if (n && !/^(parking|stationnement|parc de stationnement)$/i.test(n)) return n;
	const label = t(lang, p.type === 'other' || !TYPES.includes(p.type) ? 'genericParking' : p.type);
	const where = (p.address || street || p.commune || '').trim();
	return where ? `${label} · ${where}` : label;
}
