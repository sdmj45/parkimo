import { BRAND, siteName } from '$lib/config';
export const prerender = true;
export const GET = () =>
	new Response(
		JSON.stringify({
			name: siteName('en'),
			short_name: BRAND || 'Parking',
			start_url: '/',
			display: 'standalone',
			background_color: '#ffffff',
			theme_color: '#1d4ed8',
			icons: [{ src: '/icon.svg', sizes: 'any', type: 'image/svg+xml', purpose: 'any' }]
		}),
		{ headers: { 'content-type': 'application/manifest+json' } }
	);
