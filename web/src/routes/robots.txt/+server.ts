import { SITE_URL } from '$lib/config';
export const prerender = true;
export const GET = () => new Response(`User-agent: *\nAllow: /\n\nSitemap: ${SITE_URL}/sitemap.xml\n`, { headers: { 'content-type': 'text/plain' } });
