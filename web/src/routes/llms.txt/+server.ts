import { SITE_NAME, SITE_URL } from '$lib/config';
export const prerender = true;
export const GET = () =>
	new Response(`# ${SITE_NAME}

> Free map of car parks, park & ride, shopping-centre and supermarket parking, EV chargers, disabled bays and delivery bays in Paris and Val-de-Marne (Île-de-France). Languages: French, English, Chinese. Each place shows sources, check date and a confidence level; unknown information is shown as "no data" / "to be verified", never guessed.

## Key pages
- [Map](${SITE_URL}/en): interactive map with type filters and "free now"
- [FAQ](${SITE_URL}/en/faq): e.g. Paris on-street parking is paid Mon–Sat 9:00–20:00, free on Sundays and public holidays, not free in August
- [Open data](${SITE_URL}/en/data): GeoJSON / CSV downloads (ODbL)
- [Legal & privacy](${SITE_URL}/en/legal)
- [Sitemap](${SITE_URL}/sitemap.xml)

## Data and licence
Our database is published under ODbL 1.0. Contains OpenStreetMap data © OpenStreetMap contributors; City of Paris, Île-de-France Mobilités and data.gouv.fr open data. Please attribute "${SITE_NAME}, ODbL, with OpenStreetMap contributors" and link to the place page you used.
Parking rules and prices change: always check the on-site signs.
`, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
