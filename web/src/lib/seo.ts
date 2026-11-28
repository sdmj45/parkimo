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
	return [...m.values()];
})();

export const placesOfCommune = (slug: string) =>
	places.filter((p) => p.commune && slugify(p.commune.replace(/（.*?）|\(.*?\)/g, '')) === slug);

export const communeSlug = (commune?: string) => (commune ? slugify(commune.replace(/（.*?）|\(.*?\)/g, '')) : '');

export const ALL_LANGS = LANGS;

export type StreetRule = { id: string; scope: string; label: string; schedule: Schedule; note: string; sources: string[]; checked: string; confidence: string };
/** 路边规则按地点名前缀匹配（如 "Paris 8" → Paris） */
export const streetRuleFor = (commune: string): StreetRule | undefined =>
	(streetRules as StreetRule[]).find((r) => commune === r.scope || commune.startsWith(r.scope + ' '));
