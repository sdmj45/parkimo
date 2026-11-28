import { detailPlaces } from '$lib/server/places';
export const load = () => ({ count: detailPlaces.length });
