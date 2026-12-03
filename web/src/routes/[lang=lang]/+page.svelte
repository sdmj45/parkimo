<script lang="ts">
	import { page } from '$app/state';
	import Seo from '$lib/components/Seo.svelte';
	import { siteName } from '$lib/config';
	import { onMount } from 'svelte';
	import type { Geometry } from 'geojson';
	import FavoriteButton from '$lib/components/FavoriteButton.svelte';
	import FeeCalc from '$lib/components/FeeCalc.svelte';
	import { placePoints } from '$lib/fee';
	import { FEE_COLOR, nowStatus, type Place } from '$lib/places';
	import { placesIn, PLACES_MIN_ZOOM } from '$lib/placeTiles';
	import { t, type Lang } from '$lib/i18n';
	import DestinationSearch from '$lib/components/DestinationSearch.svelte';
	import Legend from '$lib/components/Legend.svelte';
	import PlaceCard from '$lib/components/PlaceCard.svelte';
	import { distM } from '$lib/destination';
	import { navUrl } from '$lib/nav';
	import { tripSpot, saveTripSpot, clearTripSpot, type TripSpot } from '$lib/local';
	import FeedbackForm from '$lib/components/FeedbackForm.svelte';
	import { placeTitle } from '$lib/placeName';
	import { streetLabel } from '$lib/streetLabels';
	import { LAYERS, LAYER_COLOR, LAYER_MIN_ZOOM, type LayerName, type LayerFeature, type CommuneZones, loadZones, zonesAt } from '$lib/layers';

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
	let zonesData = $state<CommuneZones[]>([]);
	onMount(() => { loadZones().then((z) => (zonesData = z)); });
	let lsel = $state<{ layer: LayerName; f: LayerFeature; geom?: Geometry } | null>(null);
	let openNow = $state(false);
	const toggle = (l: LayerName) => (active = active.includes(l) ? active.filter((x) => x !== l) : [...active, l]);

	// 底部抽屉：默认只露出搜索栏；展开后显示筛选和附近列表；点地图空白处或选中地点会自动收起
	type Snap = 'peek' | 'half' | 'full';
	let snap = $state<Snap>('peek');
	const open = $derived(snap !== 'peek');
	const setOpen = (v: boolean) => (snap = v ? (snap === 'peek' ? 'half' : snap) : 'peek');
	const closeAll = () => { snap = 'peek'; selectedId = null; lsel = null; };
	// 拖动把手：上拉到更高一档、下拉到更低一档；轻点在收起/半屏之间切换
	let dragY = 0;
	const dragStart = (e: PointerEvent) => { dragY = e.clientY; (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId); };
	const dragEnd = (e: PointerEvent) => {
		const dy = e.clientY - dragY, order: Snap[] = ['peek', 'half', 'full'], i = order.indexOf(snap);
		if (dy < -30) snap = order[Math.min(2, i + 1)];
		else if (dy > 30) snap = order[Math.max(0, i - 1)];
		else snap = snap === 'peek' ? 'half' : 'peek';
	};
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
	// 第一次拿到位置时展开附近列表；之后位置更新不再改变抽屉状态（否则用户收起后又会弹出）
	let streetN = $state(-1);
	let viewC = $state<[number, number]>([0, 0]);
	let reporting = $state(false);
	let dismissedC: [number, number] | null = null;
	let nodataTimer: ReturnType<typeof setTimeout>;
	// 地图停稳 1.2 s 后才确认"没有数据"，避免搜完地址、地图还在飞行时弹出
	function onstreetcount(n: number, c: [number, number]) {
		clearTimeout(nodataTimer);
		viewC = c;
		if (n !== 0) { streetN = n; reporting = false; return; }
		streetN = -1;
		nodataTimer = setTimeout(() => (streetN = 0), 1200);
	}
	const showNoData = $derived(streetN === 0 && !lsel && !selectedId && snap === 'peek' && !(dismissedC && distM(dismissedC, viewC) < 1500));
	function closeNoData() { dismissedC = viewC; reporting = false; streetN = -1; }
	let nearShown = false;
	$effect(() => { if (!me) nearShown = false; else if (!nearShown) { nearShown = true; snap = 'half'; } });
	let dest = $state<[number, number] | null>(null);
	let radius = $state(500); // 规划视图的范围圈半径（米）
	const plan = $derived(dest ? { c: dest, r: radius } : null);
	// 本次出行选定的车位（存在本机）
	let spot = $state<TripSpot | null>(null);
	onMount(() => { spot = tripSpot(); });
	const chooseSpot = (s: TripSpot) => { spot = s; saveTripSpot(s); };
	const dropSpot = () => { spot = null; clearTripSpot(); };
	let loadedPlaces = $state<Record<string, Place>>({});
	async function onbounds(b: [number, number, number, number], z: number) {
		if (z < PLACES_MIN_ZOOM) return;
		const list = await placesIn(b);
		if (list.some((p) => !(p.id in loadedPlaces))) loadedPlaces = { ...loadedPlaces, ...Object.fromEntries(list.map((p) => [p.id, p])) };
	}
	const places = $derived(Object.values(loadedPlaces));
	const items = $derived(places.filter((p) => (type === 'all' || p.type === type) && (!freeNow || nowStatus(p) === 'free')));
	const selected = $derived(places.find((p) => p.id === selectedId));
	const focus = $derived<Geometry | null>(lsel ? (lsel.geom ?? { type: 'Point', coordinates: [lsel.f.x, lsel.f.y] }) : selected ? { type: 'Point', coordinates: [selected.lon, selected.lat] } : null);
</script>

<Seo {lang} jsonld={{ '@context': 'https://schema.org', '@type': 'WebSite', name: siteName(lang), inLanguage: lang }} path="" title={siteName(lang)} description={t(lang, 'tagline')} />
{#if MapView}<MapView {items} {onbounds} {selectedId} onselect={(id) => { selectedId = id; lsel = null; snap = 'peek'; }} {focus} activeLayers={active} {satellite} {dest} {plan} {me} {follow} onunfollow={() => (follow = false)} onbackground={closeAll} onzoom={(z) => (zoom = z)} onstreetcount={onstreetcount} onlayerselect={(layer, f, geom) => { lsel = { layer, f, geom }; selectedId = null; snap = 'peek'; }} />{/if}

<Legend {lang} />
<div class="tools">
	<button class="loc" class:on={follow} aria-pressed={follow} onclick={locBtn}>◎ {follow ? t(lang, 'locateStop') : t(lang, 'locate')}</button>
	<button class="sat" class:on={satellite} aria-pressed={satellite} onclick={() => (satellite = !satellite)}>{satellite ? t(lang, 'mapPlan') : t(lang, 'satellite')}</button>
</div>
{#if locErr}<div class="err" role="status">{t(lang, 'locateDenied')}</div>{/if}
{#if zoom < PLACES_MIN_ZOOM || (active.length && zoom < LAYER_MIN_ZOOM) || (active.includes('street') && !plan && zoom < 15)}<div class="hint" role="status">{zoom < PLACES_MIN_ZOOM ? t(lang, 'zoomPlaces') : zoom < LAYER_MIN_ZOOM ? t(lang, 'zoomHint') : t(lang, 'zoomStreet')}</div>{/if}

{#if showNoData}
	<div class="nodata" role="status">
		<div class="nrow"><span>{t(lang, 'noStreetData')}</span><button class="nx" onclick={closeNoData} aria-label={t(lang, 'close')}>×</button></div>
		<button onclick={() => (reporting = !reporting)}>{t(lang, 'reportHere')}</button>
		{#if reporting}<FeedbackForm placeId={`loc:${viewC[0].toFixed(5)},${viewC[1].toFixed(5)}`} {lang} />{/if}
	</div>
{/if}

<div class="sheet {snap}">
	<div class="grab" role="button" tabindex="0" aria-label={t(lang, 'filters')} onpointerdown={dragStart} onpointerup={dragEnd} onkeydown={(e) => (e.key === 'Enter' || e.key === ' ') && setOpen(!open)}><i></i></div>
	{#if spot}
		<div class="spot" role="status">
			<strong>🅿 {t(lang, 'tripSpot')}</strong>
			<span class="sn">{spot.name}</span>
			<span class="badge" style="background:{FEE_COLOR[spot.fee] ?? FEE_COLOR.unknown}">{t(lang, spot.fee === 'unknown' ? 'groupUnsure' : spot.fee)}</span>
			<a href={navUrl('google', spot.lat, spot.lon)} target="_blank" rel="noopener noreferrer">{t(lang, 'navGoogle')}</a>
			<a href={navUrl('waze', spot.lat, spot.lon)} target="_blank" rel="noopener noreferrer">{t(lang, 'navWaze')}</a>
			<button onclick={dropSpot}>{t(lang, 'clearSpot')}</button>
		</div>
	{/if}
	{#if lsel}
		{@const f = lsel.f}
		{@const fee = f.f === 'paid' ? 'paid' : f.f === 'free' ? 'free' : 'unknown'}
		{@const SRC = { paris: 'Ville de Paris · opendata.paris.fr', saemes: 'Saemes · opendata.saemes.fr', versailles: 'CA Versailles Grand Parc · data.gouv.fr', argenteuil: 'Ville d\'Argenteuil · data.gouv.fr', antony: 'Ville d\'Antony · ville-antony.fr' } as Record<string, string>}
		{@const src = f.o === 'pipeline' ? String(f.sn ?? 'sources officielles') : (SRC[String(f.o)] ?? 'OpenStreetMap (ODbL)')}
		{@const pl = f.o === 'pipeline' && !f.i}
		{@const zc = lsel.layer === 'street' && !f.f && !f.i && f.o !== 'paris' && f.o !== 'pipeline' ? zonesAt(zonesData, f.x, f.y) : null}
		{@const zl = zc ? [`${t(lang, 'zonesTitle')} · ${zc.n}`, ...zc.z.map((z) => [z.z, z.p && `${t(lang, 'zonesPrice')}: ${z.p}`, z.h && `${t(lang, 'zonesHours')}: ${z.h}`, z.e].filter(Boolean).join(' · '))] : []}
		{@const plText = String((lang === 'zh' ? f.tz : lang === 'en' ? f.te : f.t) ?? f.t ?? '')}
		<PlaceCard {lang}
			title={lsel.layer === 'ev' ? String(f.n || t(lang, 'layer_ev')) : lsel.layer === 'street' ? (f.a ? `${t(lang, 'streetParking')} · ${f.a}` : t(lang, 'streetParking')) : t(lang, 'layer_' + lsel.layer)}
			badge={lsel.layer === 'street' ? { text: f.i ? t(lang, 'inferBadge') : f.pt ? t(lang, 'paidPartial') : t(lang, fee), color: FEE_COLOR[f.i ? 'unknown' : fee] } : undefined}
			fold={pl && f.q ? { label: t(lang, 'officialText'), text: String(f.q) } : undefined}
			lat={f.y} lon={f.x} onclose={() => (lsel = null)}
			lines={[...(lsel.layer === 'ev'
				? [`${f.o ?? ''} · ${f.k} ${t(lang, 'points')}${f.w ? ' · max ' + f.w + ' kW' : ''}${f.t ? ' · ' + f.t : ''}`, `${t(lang, 'hours')}: ${f.h ?? t(lang, 'noData')} · ${t(lang, 'access')}: ${f.c ?? t(lang, 'noData')}`, `${t(lang, 'checked')}: ${f.d ?? t(lang, 'noData')} · IRVE / data.gouv.fr`]
				: lsel.layer === 'street' && f.o && f.o !== 'paris'
				? (f.i ? [t(lang, 'inferNote'), f.t ? String(f.t) : '', f.l ? `${f.l} m` : '', `${t(lang, 'basis')}: ${f.e}`, `${t(lang, 'checked')}: ${f.d ?? t(lang, 'noData')} · ${src}`]
					: pl ? [plText, f.l ? `${f.l} m` : '', `${t(lang, 'basis')}: ${f.e}`, `${t(lang, 'checked')}: ${f.d ?? t(lang, 'noData')} · ${src}`]
					: [[f.z, f.l ? `${f.l} m` : ''].filter(Boolean).join(' · '), f.t ? `${t(lang, 'zoneRule')}: ${f.t}` : '', `${t(lang, 'basis')}: ${f.e}`, `${t(lang, 'checked')}: ${f.d ?? t(lang, 'noData')} · ${src}`])
				: lsel.layer === 'street'
				? [[f.p && streetLabel(f.p, lang), f.s && streetLabel(f.s, lang), f.l ? `${f.l} m` : ''].filter(Boolean).join(' · '), `${t(lang, 'spaces')}: ${f.k ?? t(lang, 'noData')}${f.r && f.r !== f.f ? ' · ' + streetLabel(f.r, lang) : ''}`, f.e ? `${t(lang, 'basis')}: ${f.o === 'paris' ? 'Ville de Paris' : 'OSM'} ${f.e}` : f.f ? '' : t(lang, 'noFeeInfo'), `${t(lang, 'checked')}: ${f.d ?? t(lang, 'noData')} · ${f.o === 'paris' ? 'opendata.paris.fr' : 'OpenStreetMap (ODbL)'}`]
				: [`${t(lang, 'spaces')}: ${f.k ?? t(lang, 'noData')}${f.r ? ' · ' + f.r : ''}`, `${t(lang, 'checked')}: ${f.d ?? t(lang, 'noData')} · opendata.paris.fr`]), ...zl]}>
			{#snippet extra()}<button class="pickbtn" onclick={() => chooseSpot({ id: String(f.id), name: `${t(lang, 'streetShort')} · ${f.a ?? t(lang, 'noData')}`, lat: Number(f.y), lon: Number(f.x), fee: f.i ? 'unknown' : f.f === 'paid' ? 'paid' : f.f === 'free' ? 'free' : 'unknown', kind: 'street' })}>{t(lang, 'pickHere')}</button><FeedbackForm placeId={String(f.id)} {lang} lat={Number(f.y)} lon={Number(f.x)} />{/snippet}
		</PlaceCard>
	{:else if selected}
		<PlaceCard {lang} title={placeTitle(selected, lang)} badge={{ text: t(lang, selected.fee), color: FEE_COLOR[selected.fee] }}
			lines={[selected.address ?? selected.commune ?? '', selected.spaces ? `${t(lang, 'spaces')}: ${selected.spaces}` : '']} lat={selected.lat} lon={selected.lon} onclose={() => (selectedId = null)}>
			{#snippet extra()}
				<button class="pickbtn" onclick={() => chooseSpot({ id: selected.id, name: placeTitle(selected, lang), lat: selected.lat, lon: selected.lon, fee: selected.fee, kind: 'place' })}>{t(lang, 'pickHere')}</button>
				{#if !selected.id.startsWith('osm-')}<FavoriteButton id={selected.id} name={selected.name} {lang} />{/if}
				{#if placePoints(selected).length}<FeeCalc {lang} points={placePoints(selected)} maxHours={24} compact />{/if}
				{#if !selected.nd}<a href="/{lang}/place/{selected.id}">{t(lang, 'details')} →</a>{:else if selected.sources?.[0]}<a href={selected.sources[0]} target="_blank" rel="noopener">{selected.id.startsWith('osm-') ? 'OpenStreetMap' : t(lang, 'sources')} →</a>{/if}
				<FeedbackForm placeId={selected.id} {lang} lat={selected.lat} lon={selected.lon} />
			{/snippet}
		</PlaceCard>
	{/if}
	<div class="bar">
		<div class="grow"><DestinationSearch {lang} {me} bind:radius onSpot={chooseSpot} known={places} streetOn={active.includes('street')} onStreet={(f, geom) => { lsel = { layer: 'street', f: f as unknown as LayerFeature, geom: geom as Geometry }; selectedId = null; snap = 'peek'; }} showList={open} {freeNow} {openNow} onopen={() => { if (snap === 'peek') snap = 'half'; selectedId = null; lsel = null; }} onDest={(d) => { dest = d; if (d) follow = false; }} onPlaces={(l) => (loadedPlaces = { ...loadedPlaces, ...Object.fromEntries(l.map((p) => [p.id, p])) })} onPick={(id) => { selectedId = id; lsel = null; snap = 'peek'; }}>
			<div class="filters">
				<div class="chips">
					<button class:on={type === 'all'} onclick={() => (type = 'all')}>{t(lang, 'all')}</button>
					{#each types as k}<button class:on={type === k} onclick={() => (type = k)}>{t(lang, k)}</button>{/each}
				</div>
				<div class="chips">
					<label><input type="checkbox" bind:checked={freeNow} /> {t(lang, 'freeNow')}</label>
					<label><input type="checkbox" bind:checked={openNow} /> {t(lang, 'openNow')}</label>
					{#each LAYERS as l}
						<button class:on={active.includes(l)} style={active.includes(l) ? `background:${LAYER_COLOR[l]};border-color:${LAYER_COLOR[l]}` : ''} onclick={() => toggle(l)}>{t(lang, 'layer_' + l)}</button>
					{/each}
				</div>
				<span class="count">{items.length} {t(lang, 'count')}</span>
			</div>
		</DestinationSearch></div>
	</div>
</div>

<style>
	.nodata { position: absolute; left: 50%; transform: translateX(-50%); bottom: 4.5rem; z-index: 5; max-width: min(92vw, 26rem); max-height: 60vh; overflow: auto; background: var(--bg, #fff); color: inherit; padding: .5rem .75rem; border-radius: .75rem; box-shadow: 0 2px 10px rgba(0,0,0,.25); font-size: .85rem; display: flex; flex-direction: column; gap: .4rem; }
	.nodata button { align-self: flex-start; }
	.nrow { display: flex; gap: .5rem; align-items: flex-start; }
	.nodata .nx { align-self: auto; border: 0; background: none; font-size: 1.4rem; line-height: 1; min-width: 2.2rem; min-height: 2.2rem; cursor: pointer; color: inherit; margin: -.3rem -.4rem 0 0; }
	.tools { position: absolute; right: 0.5rem; top: 0.6rem; z-index: 3; display: flex; flex-direction: column; gap: 0.4rem; align-items: flex-end; }
	.tools button { box-shadow: 0 1px 6px rgb(0 0 0 / 0.25); min-height: 2.6rem; padding: 0.25rem 0.9rem; font-size: 0.95rem; }
	.err, .hint { position: absolute; left: 5.5rem; right: 9rem; top: 0.6rem; z-index: 3; background: #fff; border-radius: 0.5rem; padding: 0.4rem 0.6rem; font-size: 0.85rem; color: #6b7280; box-shadow: 0 1px 6px rgb(0 0 0 / 0.25); }
	.err { top: 3.4rem; }
	.sheet { position: absolute; left: 0; right: 0; bottom: 0; max-width: 40rem; z-index: 4; background: #fff; border-radius: 0.9rem 0.9rem 0 0; box-shadow: 0 -2px 10px rgb(0 0 0 / 0.25); max-height: 40%; overflow: auto; overscroll-behavior: contain; padding-bottom: env(safe-area-inset-bottom); transition: max-height 0.2s; }
	.sheet.half { max-height: 58%; }
	.sheet.full { max-height: 92%; }
	.sheet.peek { max-height: 44%; }
	.grab { position: sticky; top: 0; z-index: 1; background: #fff; height: 1.5rem; display: flex; align-items: center; justify-content: center; touch-action: none; cursor: grab; }
	.grab i { width: 2.6rem; height: 0.3rem; border-radius: 999px; background: #cbd5e1; }
	.bar { display: block; }
	.spot { display: flex; flex-wrap: wrap; gap: 0.4rem; align-items: center; padding: 0.4rem 0.7rem; background: #eff6ff; border-bottom: 1px solid #bfdbfe; font-size: 0.85rem; }
	.spot .sn { flex: 1 1 8rem; min-width: 0; }
	.spot a { color: #1d4ed8; }
	.badge { color: #fff; border-radius: 0.3rem; padding: 0.05rem 0.4rem; font-size: 0.75rem; }
	.pickbtn { border-color: #1d4ed8; color: #1d4ed8; }
	.grow { min-width: 0; }
	.filters { padding: 0.1rem 0.6rem 0.5rem; display: flex; flex-direction: column; gap: 0.4rem; }
	.chips { display: flex; gap: 0.35rem; overflow-x: auto; align-items: center; padding-bottom: 0.1rem; scrollbar-width: none; }
	.chips button, .chips label { flex: none; white-space: nowrap; }
	button { border: 1px solid #d1d5db; background: #fff; border-radius: 999px; padding: 0.25rem 0.7rem; cursor: pointer; font: inherit; font-size: 0.85rem; }
	button.on { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }
	label { font-size: 0.85rem; margin-left: 0.25rem; }
	.count { font-size: 0.8rem; color: #6b7280; }
</style>
