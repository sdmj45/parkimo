/// <reference types="@sveltejs/kit" />
/// <reference lib="webworker" />
import { immutable, assets, prerendered } from '$app/manifest';
import { version } from '$app/env';
import { isLiveLayer } from './lib/swRouting';

const sw = self as unknown as ServiceWorkerGlobalScope;
const CORE = `core-${version}`; // 应用外壳：安装时预缓存
const RUNTIME = `runtime-${version}`; // 访问过的页面和数据：按需缓存
const norm = (a: { path: string }) => (a.path.startsWith('/') ? a.path : '/' + a.path);
const BULK = /^\/(places|layers|data|admin)(\/|\.|$)|\/(place|parking)\//; // 体量大或非必要的内容不预缓存
const SHELL = ['/', '/fr', '/en', '/zh', '/manifest.webmanifest', '/icon.svg', '/icon-192.png', '/icon-512.png', '/apple-touch-icon.png', '/404.html'];
const PRECACHE = [...new Set([...immutable.map(norm), ...assets.map(norm).filter((p) => !BULK.test(p)), ...prerendered.map(norm).filter((p) => SHELL.includes(p) || /^\/(fr|en|zh)\/(faq|legal)$/.test(p))])];
const MAX_RUNTIME = 400; // 运行时缓存条数上限

sw.addEventListener('install', (e) => {
	e.waitUntil(caches.open(CORE).then((c) => c.addAll(PRECACHE)).then(() => sw.skipWaiting()));
});
sw.addEventListener('activate', (e) => {
	e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CORE && k !== RUNTIME).map((k) => caches.delete(k)))).then(() => sw.clients.claim()));
});

async function remember(req: Request, res: Response) {
	if (!res.ok || res.type === 'opaque') return;
	const c = await caches.open(RUNTIME);
	await c.put(req, res);
	const keys = await c.keys();
	if (keys.length > MAX_RUNTIME) await Promise.all(keys.slice(0, keys.length - MAX_RUNTIME).map((k) => c.delete(k)));
}

sw.addEventListener('fetch', (e) => {
	const req = e.request;
	const url = new URL(req.url);
	if (req.method !== 'GET' || url.origin !== sw.location.origin || url.pathname.startsWith('/api/')) return;
	e.respondWith(
		(async () => {
			const core = await caches.match(req);
			if (core && (immutable.some((a) => norm(a) === url.pathname) || url.pathname.startsWith('/_app/immutable/'))) return core; // 带哈希的文件永不变
			if (req.mode === 'navigate') {
				// 页面：网络优先，离线时用缓存，再退回对应语言首页
				try {
					const res = await fetch(req);
					e.waitUntil(remember(req, res.clone()));
					return res;
				} catch {
					const lang = url.pathname.split('/')[1];
					return (await caches.match(req)) ?? (await caches.match(['fr', 'en', 'zh'].includes(lang) ? `/${lang}` : '/fr')) ?? (await caches.match('/404.html')) ?? Response.error();
				}
			}
			// 街段图层：网络优先（后台改动发布后立即可见），离线才用缓存
			if (isLiveLayer(url.pathname)) {
				try {
					const res = await fetch(req);
					e.waitUntil(remember(req, res.clone()));
					return res;
				} catch {
					return (await caches.match(req)) ?? Response.error();
				}
			}
			// 数据/静态文件：缓存优先，后台更新
			const hit = core;
			const net = fetch(req).then((res) => { e.waitUntil(remember(req, res.clone())); return res; });
			return hit ?? net.catch(() => Response.error());
		})()
	);
});
