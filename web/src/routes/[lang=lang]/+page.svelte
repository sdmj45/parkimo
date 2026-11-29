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
	import PlaceCard from '$lib/components/PlaceCard.svelte';
	import { placeTitle } from '$lib/placeName';
	import { streetLabel } from '$lib/streetLabels';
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
	let active = $state<LayerName[]>(['street']); // 路边停车默认打开
	let zoom = $state(11.5);
	let satellite = $state(false);
	let lsel = $state<{ layer: LayerName; f: LayerFeature } | null>(null);
	const toggle = (l: LayerName) => (active = active.includes(l) ? active.filter((x) => x !== l) : [...active, l]);

	// 底部抽屉：默认只露出搜索栏；展开后显示筛选和附近列表；点地图空白处或选中地点会自动收起
	let open = $state(false);
	const closeAll = () => { open = false; selectedId = null; lsel = null; };
	// 实时定位：持续跟随，并列出附近停车场
	let me = $state<[number, number] | null>(null);
	let follow = $state(false);
	let locErr = $state(false);
	let watchId: number | null = null;
	function stopLocate() { if (watchId != null) navigator.geolocation.clearWatch(watchId); watchId = null; me = null; follow = false; }
	function locBtn() { if (watchId == null) locate(); else if (!follow) follow = true; else stopLocate(); }
	function locate() {
		if (!('geolocation' in navigator)) { locErr = true; return; }
		locErr = false; follow = true;
		watchId = navigator.geolocation.watchPosition(
			(p) => { me = [p.coords.latitude, p.coords.longitude]; },
			() => { locErr = true; stopLocate(); },
			{ enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
		);
	}
	$effect(() => { if (me) open = true; });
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
{#if MapView}<MapView {items} {onbounds} {selectedId} onselect={(id) => { selectedId = id; lsel = null; open = false; }} activeLayers={active} {satellite} {dest} {me} {follow} onunfollow={() => (follow = false)} onbackground={closeAll} onzoom={(z) => (zoom = z)} onlayerselect={(layer, f) => { lsel = { layer, f }; selectedId = null; open = false; }} />{/if}

<Legend {lang} />
<div class="tools">
	<button class="loc" class:on={follow} aria-pressed={follow} aria-label={follow ? t(lang, 'locateStop') : t(lang, 'locate')} title={follow ? t(lang, 'locateStop') : t(lang, 'locate')} onclick={locBtn}>◎</button>
	<button class="sat" class:on={satellite} aria-pressed={satellite} onclick={() => (satellite = !satellite)}>{satellite ? t(lang, 'mapPlan') : t(lang, 'satellite')}</button>
</div>
{#if locErr}<div class="err" role="status">{t(lang, 'locateDenied')}</div>{/if}
{#if zoom < PLACES_MIN_ZOOM || (active.length && zoom < LAYER_MIN_ZOOM)}<div class="hint" role="status">{zoom < PLACES_MIN_ZOOM ? t(lang, 'zoomPlaces') : t(lang, 'zoomHint')}</div>{/if}

<div class="sheet">
	{#if lsel}
		{@const f = lsel.f}
		{@const fee = f.f === 'paid' ? 'paid' : f.f === 'free' ? 'free' : 'unknown'}
		<PlaceCard {lang}
			title={lsel.layer === 'ev' ? String(f.n || t(lang, 'layer_ev')) : lsel.layer === 'street' ? (f.a ? `${t(lang, 'streetParking')} · ${f.a}` : t(lang, 'streetParking')) : t(lang, 'layer_' + lsel.layer)}
			badge={lsel.layer === 'street' ? { text: t(lang, fee), color: FEE_COLOR[fee] } : undefined}
			lat={f.y} lon={f.x} onclose={() => (lsel = null)}
			lines={lsel.layer === 'ev'
				? [`${f.o ?? ''} · ${f.k} ${t(lang, 'points')}${f.w ? ' · max ' + f.w + ' kW' : ''}${f.t ? ' · ' + f.t : ''}`, `${t(lang, 'hours')}: ${f.h ?? t(lang, 'noData')} · ${t(lang, 'access')}: ${f.c ?? t(lang, 'noData')}`, `${t(lang, 'checked')}: ${f.d ?? t(lang, 'noData')} · IRVE / data.gouv.fr`]
				: lsel.layer === 'street'
				? [[f.p && streetLabel(f.p, lang), f.s && streetLabel(f.s, lang), f.l ? `${f.l} m` : ''].filter(Boolean).join(' · '), `${t(lang, 'spaces')}: ${f.k ?? t(lang, 'noData')}${f.r && f.r !== f.f ? ' · ' + streetLabel(f.r, lang) : ''}`, `${t(lang, 'checked')}: ${f.d ?? t(lang, 'noData')} · ${f.o === 'paris' ? 'Ville de Paris / opendata.paris.fr' : 'OpenStreetMap (ODbL)'}`]
				: [`${t(lang, 'spaces')}: ${f.k ?? t(lang, 'noData')}${f.r ? ' · ' + f.r : ''}`, `${t(lang, 'checked')}: ${f.d ?? t(lang, 'noData')} · opendata.paris.fr`]} />
	{:else if selected}
		<PlaceCard {lang} title={placeTitle(selected, lang)} badge={{ text: t(lang, selected.fee), color: FEE_COLOR[selected.fee] }}
			lines={[selected.address ?? selected.commune ?? '']} lat={selected.lat} lon={selected.lon} onclose={() => (selectedId = null)}>
			{#snippet extra()}
				{#if !selected.id.startsWith('osm-')}<FavoriteButton id={selected.id} name={selected.name} {lang} />{/if}
				{#if placePoints(selected).length}<FeeCalc {lang} points={placePoints(selected)} maxHours={24} compact />{/if}
				{#if !selected.nd}<a href="/{lang}/place/{selected.id}">{t(lang, 'details')} →</a>{:else if selected.sources?.[0]}<a href={selected.sources[0]} target="_blank" rel="noopener">{selected.id.startsWith('osm-') ? 'OpenStreetMap' : t(lang, 'sources')} →</a>{/if}
			{/snippet}
		</PlaceCard>
	{/if}
	<div class="bar">
		<div class="grow"><DestinationSearch {lang} {me} showList={open} onopen={() => { open = true; selectedId = null; lsel = null; }} onDest={(d) => (dest = d)} onPlaces={(l) => (loadedPlaces = { ...loadedPlaces, ...Object.fromEntries(l.map((p) => [p.id, p])) })} onPick={(id) => { selectedId = id; lsel = null; open = false; }} /></div>
		<button class="ftoggle" class:on={open} aria-expanded={open} onclick={() => (open = !open)}>{open ? '▾' : '▴ ' + t(lang, 'filters')}</button>
	</div>
	{#if open}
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
	{/if}
</div>

<style>
	.tools { position: absolute; right: 0.5rem; top: 2.6rem; z-index: 3; display: flex; flex-direction: column; gap: 0.4rem; align-items: flex-end; }
	.tools button { box-shadow: 0 1px 6px rgb(0 0 0 / 0.25); min-height: 2.6rem; }
	.loc { width: 2.6rem; font-size: 1.4rem; padding: 0; line-height: 1; }
	.err, .hint { position: absolute; left: 5.5rem; right: 3.8rem; top: 0.5rem; z-index: 3; background: #fff; border-radius: 0.5rem; padding: 0.4rem 0.6rem; font-size: 0.85rem; color: #6b7280; box-shadow: 0 1px 6px rgb(0 0 0 / 0.25); }
	.hint { top: 0.5rem; }
	.err { top: 3.2rem; }
	.sheet { position: absolute; left: 0; right: 0; bottom: 0; max-width: 40rem; z-index: 4; background: #fff; border-radius: 0.9rem 0.9rem 0 0; box-shadow: 0 -2px 10px rgb(0 0 0 / 0.25); max-height: 65%; overflow: auto; overscroll-behavior: contain; padding-bottom: env(safe-area-inset-bottom); }
	.bar { display: flex; align-items: flex-start; gap: 0.3rem; padding-right: 0.5rem; }
	.grow { flex: 1; min-width: 0; }
	.ftoggle { margin-top: 0.5rem; white-space: nowrap; min-height: 2.4rem; }
	.filters { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; padding: 0.2rem 0.6rem 0.7rem; }
	button { border: 1px solid #d1d5db; background: #fff; border-radius: 999px; padding: 0.25rem 0.7rem; cursor: pointer; font: inherit; font-size: 0.85rem; }
	button.on { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }
	label { font-size: 0.85rem; margin-left: 0.25rem; }
	.count { font-size: 0.8rem; color: #6b7280; margin-left: auto; }
</style>
