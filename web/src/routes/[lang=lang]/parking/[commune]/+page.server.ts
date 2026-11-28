import { error } from '@sveltejs/kit';
import { LANGS } from '$lib/i18n';
import { communes, placesOfCommune } from '$lib/server/communes';

export const entries = () => communes.flatMap((c) => LANGS.map((lang) => ({ lang, commune: c.slug })));
export const load = ({ params }) => {
	const c = communes.find((x) => x.slug === params.commune);
	if (!c) error(404, 'Not found');
	return { commune: c, items: placesOfCommune(c.slug) };
};
