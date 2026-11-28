import { places } from './places';
import { LANGS } from './i18n';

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
