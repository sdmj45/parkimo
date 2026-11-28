import { SITE_URL } from '$lib/config';
import { LANGS } from '$lib/i18n';
import { places } from '$lib/places';
import { communes } from '$lib/seo';

export const prerender = true;
export const GET = () => {
	const paths = ['', '/legal', '/faq', '/data', ...communes.map((c) => `/parking/${c.slug}`), ...places.map((p) => `/place/${p.id}`)];
	const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
	const urls = paths.flatMap((p) => LANGS.map((l) => `<url><loc>${esc(`${SITE_URL}/${l}${p}`)}</loc>${LANGS.map((a) => `<xhtml:link rel="alternate" hreflang="${a}" href="${esc(`${SITE_URL}/${a}${p}`)}"/>`).join('')}</url>`));
	return new Response(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">${urls.join('')}</urlset>`, { headers: { 'content-type': 'application/xml' } });
};
