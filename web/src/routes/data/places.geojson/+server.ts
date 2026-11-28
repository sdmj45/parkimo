import { detailPlaces as places } from '$lib/server/places';
export const prerender = true;
export const GET = () =>
	new Response(JSON.stringify({
		type: 'FeatureCollection',
		license: 'ODbL-1.0; contains OpenStreetMap data © OpenStreetMap contributors; City of Paris, Île-de-France Mobilités, data.gouv.fr',
		features: places.map((p) => {
			const { lat, lon, ...props } = p;
			return { type: 'Feature', geometry: { type: 'Point', coordinates: [lon, lat] }, properties: props };
		})
	}), { headers: { 'content-type': 'application/geo+json' } });
