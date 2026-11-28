/// <reference types="@sveltejs/kit" />
/// <reference lib="webworker" />
import { immutable, assets, prerendered } from '$app/manifest';
import { version } from '$app/env';

const sw = self as unknown as ServiceWorkerGlobalScope;
const CACHE = `cache-${version}`;
const ASSETS = [...immutable, ...assets, ...prerendered].map((a) => (a.path.startsWith('/') ? a.path : '/' + a.path));

sw.addEventListener('install', (e) => {
	e.waitUntil(caches.open(CACHE).then((c) => c.addAll(ASSETS)).then(() => sw.skipWaiting()));
});
sw.addEventListener('activate', (e) => {
	e.waitUntil(
		caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => sw.clients.claim())
	);
});
sw.addEventListener('fetch', (e) => {
	if (e.request.method !== 'GET' || new URL(e.request.url).origin !== sw.location.origin) return;
	e.respondWith(
		caches.match(e.request).then((hit) => hit ?? fetch(e.request).catch(() => caches.match('/404.html') as Promise<Response>))
	);
});
