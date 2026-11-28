import { detailPlaces as places } from '$lib/server/places';
export const prerender = true;
const cols = ['id', 'name', 'type', 'lat', 'lon', 'address', 'commune', 'dept', 'spaces', 'operator', 'fee', 'freeRule', 'rateNote', 'hours', 'confidence', 'sources', 'checked'] as const;
const cell = (v: unknown) => {
	const s = Array.isArray(v) ? v.join(' | ') : v == null ? '' : String(v);
	return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};
export const GET = () =>
	new Response('﻿' + [cols.join(','), ...places.map((p) => cols.map((c) => cell((p as Record<string, unknown>)[c])).join(','))].join('\n') + '\n', { headers: { 'content-type': 'text/csv; charset=utf-8' } });
