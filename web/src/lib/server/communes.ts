import { detailPlaces as places } from './places';
import { slugify } from '../seo';
import streetRules from '../data/street_rules.json';

/** 城市/区落地页：只收录有 commune 字段的非 OSM 批量地点 */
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

