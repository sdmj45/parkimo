import { error } from '@sveltejs/kit';
import { LANGS } from '$lib/i18n';
import { detailPlaces as places } from '$lib/server/places';

export const entries = () => places.flatMap((p) => LANGS.map((lang) => ({ lang, id: p.id })));
export const load = ({ params }) => {
	const place = places.find((p) => p.id === params.id);
	if (!place) error(404, 'Not found');
	return { place };
};
