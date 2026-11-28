import { places } from './places';
import { LANGS } from './i18n';
import streetRules from './data/street_rules.json';
import type { Schedule } from './rules';

export const slugify = (s: string) =>
	s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** 城市/区落地页：只收录有 commune 字段的地点 */
export const communes = (() => {
	const m = new Map<string, { slug: string; name: string }>();
	for (const p of places) {
		if (!p.commune) continue;
		const slug = slugify(p.commune.replace(/（.*?）|\(.*?\)/g, ''));
		if (slug && !m.has(slug)) m.set(slug, { slug, name: p.commune.replace(/（.*?）|\(.*?\)/g, '').trim() });
	}
	for (const r of streetRules as { scope: string }[]) {
		const slug = slugify(r.scope);
		if (!m.has(slug)) m.set(slug, { slug, name: r.scope });
	}
	return [...m.values()];
})();

export const placesOfCommune = (slug: string) =>
	places.filter((p) => p.commune && slugify(p.commune.replace(/（.*?）|\(.*?\)/g, '')) === slug);

export const communeSlug = (commune?: string) => (commune ? slugify(commune.replace(/（.*?）|\(.*?\)/g, '')) : '');

export const ALL_LANGS = LANGS;

export type StreetRule = { id: string; scope: string; label: string; schedule?: Schedule; note: string; sources: string[]; checked: string; confidence: string;
	price?: { max_hours: number; step_minutes: number; source_date: string; zones: Record<string, { label: string; arr: number[]; visitor: Record<string, number> }>; resident_vl: { day: number; week: number } } };
/** 路边规则按地点名前缀匹配（如 "Paris 8" → Paris） */
export const streetRuleFor = (commune: string): StreetRule | undefined =>
	(streetRules as StreetRule[]).find((r) => commune === r.scope || commune.startsWith(r.scope + ' '));

/** 巴黎区号（"Paris 8" → 8）对应的访客价格表；非巴黎或无数据返回 undefined */
export function visitorPrices(rule: StreetRule, commune: string) {
	const n = Number(commune.replace(/\D/g, ''));
	const z = Object.values(rule.price?.zones ?? {}).find((x) => x.arr.includes(n));
	return z && rule.price ? { zone: z, price: rule.price } : undefined;
}
