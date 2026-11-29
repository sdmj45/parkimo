<script lang="ts">
	import { page } from '$app/state';
	import Seo from '$lib/components/Seo.svelte';
	import { siteName } from '$lib/config';
	import { onMount } from 'svelte';
	import FavoriteButton from '$lib/components/FavoriteButton.svelte';
	import FeeCalc from '$lib/components/FeeCalc.svelte';
	import { placePoints } from '$lib/fee';
	import { FEE_COLOR, nowStatus, type Place } from '$lib/places';
	import { placesIn, PLACES_MIN_ZOOM } from '$lib/placeTiles';
	import { t, type Lang } from '$lib/i18n';
	import DestinationSearch from '$lib/components/DestinationSearch.svelte';
	import Legend from '$lib/components/Legend.svelte';
	import NavButtons from '$lib/components/NavButtons.svelte';
	import { LAYERS, LAYER_COLOR, LAYER_MIN_ZOOM, type LayerName, type LayerFeature } from '$lib/layers';

	const lang = $derived(page.params.lang as Lang);
	const types = ['garage', 'park_ride', 'mall', 'supermarket', 'municipal', 'other'];
	// 地图（maplibre 约 200 KB+）延后到首屏绘制之后再加载，改善 LCP/TBT
	let MapView = $state<typeof import('$lib/components/Map.svelte').default | null>(null);
	onMount(() => {
		const load = () => import('$lib/components/Map.svelte').then((m) => (MapView = m.default));
		// 页面 load 之后、浏览器空闲时再加载；最迟 1.5 秒
		const idle = () => ('requestIdleCallback' in window ? requestIdleCallback(load, { timeout: 1500 }) : setTimeout(load, 300));
		if (document.readyState === 'complete') idle(); else addEventListener('load', idle, { once: true });
		return () => removeEventListener('load', idle);
	});
	let type = $state('all');
	let freeNow = $state(false);
	let selectedId = $state<string | null>(null);
	let active = $state<LayerName[]>([]);
	let zoom = $state(11.5);
	let satellite = $state(false);
	let lsel = $state<{ layer: LayerName; f: LayerFeature } | null>(null);
	const toggle = (l: LayerName) => (active = active.includes(l) ? active.filter((x) => x !== l) : [...active, l]);

	let dest = $state<[number, number] | null>(null);
	let loadedPlaces = $state<Record<string, Place>>({});
	async function onbounds(b: [number, number, number, number], z: number) {
		if (z < PLACES_MIN_ZOOM) return;
		const list = await placesIn(b);
		if (list.some((p) => !(p.id in loadedPlaces))) loadedPlaces = { ...loadedPlaces, ...Object.fromEntries(list.map((p) => [p.id, p])) };
	}
	const places = $derived(Object.values(loadedPlaces));
	const items = $derived(places.filter((p) => (type === 'all' || p.type === type) && (!freeNow || nowStatus(p) === 'free')));
	const selected = $derived(places.find((p) => p.id === selectedId));
</script>

<Seo {lang} jsonld={{ '@context': 'https://schema.org', '@type': 'WebSite', name: siteName(lang), inLanguage: lang }} path="" title={siteName(lang)} description={t(lang, 'tagline')} />
{#if MapView}<MapView {items} {onbounds} {selectedId} onselect={(id) => { selectedId = id; lsel = null; }} activeLayers={active} {satellite} {dest} onzoom={(z) => (zoom = z)} onlayerselect={(layer, f) => { lsel = { layer, f }; selectedId = null; }} />{/if}

<Legend {lang} />
<button class="sat" class:on={satellite} aria-pressed={satellite} onclick={() => (satellite = !satellite)}>{satellite ? t(lang, 'mapPlan') : t(lang, 'satellite')}</button>
<div class="panel">
	<DestinationSearch {lang} onDest={(d) => (dest = d)} onPlaces={(l) => (loadedPlaces = { ...loadedPlaces, ...Object.fromEntries(l.map((p) => [p.id, p])) })} onPick={(id) => { selectedId = id; lsel = null; }} />
	<div class="filters">
		<button class:on={type === 'all'} onclick={() => (type = 'all')}>{t(lang, 'all')}</button>
		{#each types as k}
			<button class:on={type === k} onclick={() => (type = k)}>{t(lang, k)}</button>
		{/each}
		<label><input type="checkbox" bind:checked={freeNow} /> {t(lang, 'freeNow')}</label>
		{#each LAYERS as l}
			<button class:on={active.includes(l)} style={active.includes(l) ? `background:${LAYER_COLOR[l]};border-color:${LAYER_COLOR[l]}` : ''} onclick={() => toggle(l)}>{t(lang, 'layer_' + l)}</button>
		{/each}
		<span class="count">{items.length} {t(lang, 'count')}</span>
	</div>
	{#if zoom < PLACES_MIN_ZOOM}<div class="card sub">{t(lang, 'zoomPlaces')}</div>{/if}
	{#if active.length && zoom < LAYER_MIN_ZOOM}<div class="card sub">{t(lang, 'zoomHint')}</div>{/if}
	{#if lsel}
		{@const f = lsel.f}
		<div class="card">
			<strong>{lsel.layer === 'ev' ? (f.n || t(lang, 'layer_ev')) : t(lang, 'layer_' + lsel.layer)}</strong>
			<div class="sub">{f.a ?? ''}</div>
			{#if lsel.layer === 'ev'}
				<div class="sub">{f.o ?? ''} · {f.k} {t(lang, 'points')}{#if f.w} · max {f.w} kW{/if}{#if f.t} · {f.t}{/if}</div>
				<div class="sub">{t(lang, 'hours')}: {f.h ?? t(lang, 'noData')} · {t(lang, 'access')}: {f.c ?? t(lang, 'noData')}</div>
			{:else if lsel.layer === 'street'}
				<div class="sub">{[f.p, f.s, f.l ? `${f.l} m` : ''].filter(Boolean).join(' · ') || t(lang, 'noData')}</div>
				<div class="sub">{t(lang, 'fee')}: {f.f === 'paid' ? t(lang, 'paid') : f.f === 'free' ? t(lang, 'free') : t(lang, 'unknown')}{#if f.r && f.r !== f.f} · {f.r}{/if} · {t(lang, 'spaces')}: {f.k ?? t(lang, 'noData')}</div>
			{:else}
				<div class="sub">{t(lang, 'spaces')}: {f.k ?? t(lang, 'noData')}{#if f.r} · {f.r}{/if}</div>
			{/if}
			<div class="sub">{t(lang, 'checked')}: {f.d ?? t(lang, 'noData')} · {lsel.layer === 'ev' ? 'IRVE / data.gouv.fr' : lsel.layer === 'street' ? 'OpenStreetMap (ODbL)' : 'opendata.paris.fr'}</div>
		</div>
	{/if}
	{#if selected}
		<div class="card">
			<strong>{selected.name}</strong>
			<span class="badge" style="background:{FEE_COLOR[selected.fee]}">{t(lang, selected.fee)}</span>
			<div class="sub">{selected.address ?? selected.commune ?? ''}</div>
			<NavButtons lat={selected.lat} lon={selected.lon} {lang} />
			{#if !selected.id.startsWith('osm-')}<FavoriteButton id={selected.id} name={selected.name} {lang} />{/if}
			{#if placePoints(selected).length}<FeeCalc {lang} points={placePoints(selected)} maxHours={24} compact />{/if}
			{#if !selected.nd}<a href="/{lang}/place/{selected.id}">{t(lang, 'details')} →</a>{:else if selected.sources?.[0]}<a href={selected.sources[0]} target="_blank" rel="noopener">{selected.id.startsWith('osm-') ? 'OpenStreetMap' : t(lang, 'sources')} →</a>{/if}
		</div>
	{/if}
</div>

<style>
	.sat { position: absolute; right: 0.5rem; bottom: 2.4rem; z-index: 2; box-shadow: 0 1px 6px rgb(0 0 0 / 0.25); }
	.panel { position: absolute; left: 0.5rem; right: 0.5rem; top: 0.5rem; max-width: 40rem; z-index: 2; display: flex; flex-direction: column; gap: 0.5rem; pointer-events: none; }
	.filters, .card { background: #fff; border-radius: 0.5rem; padding: 0.5rem; box-shadow: 0 1px 6px rgb(0 0 0 / 0.25); pointer-events: auto; }
	.filters { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; }
	button { border: 1px solid #d1d5db; background: #fff; border-radius: 999px; padding: 0.25rem 0.7rem; cursor: pointer; font: inherit; font-size: 0.85rem; }
	button.on { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }
	label { font-size: 0.85rem; margin-left: 0.25rem; }
	.count { font-size: 0.8rem; color: #6b7280; margin-left: auto; }
	.badge { color: #fff; border-radius: 0.3rem; padding: 0.05rem 0.4rem; font-size: 0.75rem; margin-left: 0.4rem; }
	.sub { color: #6b7280; font-size: 0.85rem; margin: 0.2rem 0; }
</style>
