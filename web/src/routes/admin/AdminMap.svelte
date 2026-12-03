<script lang="ts">
	import { onMount } from 'svelte';
	import * as maplibregl from 'maplibre-gl';
	import mapCss from 'maplibre-gl/dist/maplibre-gl.css?url';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
	maplibregl.setWorkerUrl(workerUrl);
	import type { Feature, FeatureCollection } from 'geojson';
	import { viewFor, effectiveFee, feeColor, type Focus, type FeatureOverride } from './mapView';
	import { cellsFor, loadCell, FOCUS_COLOR, type LayerFeature } from '$lib/layers';
	import { BASEMAP_STYLE_URL, MAP_CENTER } from '$lib/config';

	let { focus = null, locate = null, overrides, selectedId, onpick, onarea }: { focus?: Focus | null; locate?: { id: string; lat: number; lon: number; n: number } | null; overrides: Record<string, FeatureOverride>; selectedId: string | null; onpick: (f: LayerFeature) => void; onarea: (lat: number, lon: number) => void } = $props();

	const MIN_ZOOM = 14;
	let el: HTMLDivElement;
	let map: maplibregl.Map | undefined;
	let ready = false;
	let marker: maplibregl.Marker | undefined;
	let zoom = $state(12);
	let loading = $state(false);
	const feats = new Map<string, LayerFeature>(); // 与前台同一套街段图层（/layers/street/*.json）

	function data(): FeatureCollection {
		const features: Feature[] = [];
		for (const f of feats.values()) {
			const c = feeColor(effectiveFee(f, overrides[f.id]));
			const props = { id: f.id, c, sel: f.id === selectedId ? 1 : 0 };
			const g = f.g as number[][] | undefined, pg = f.pg as number[][] | undefined;
			if (Array.isArray(g) && g.length > 1) features.push({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: g } });
			else if (Array.isArray(pg) && pg.length > 2) features.push({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [[...pg, pg[0]]] } });
			else features.push({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [f.x, f.y] } });
		}
		return { type: 'FeatureCollection', features };
	}
	const refresh = () => ready && (map!.getSource('streets') as maplibregl.GeoJSONSource).setData(data());

	async function loadView() {
		if (!map || !ready) return;
		zoom = map.getZoom();
		if (zoom < MIN_ZOOM) return;
		const b = map.getBounds();
		loading = true;
		try {
			const keys = (await cellsFor('street', [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()])).slice(0, 24);
			for (const fs of await Promise.all(keys.map((k) => loadCell('street', k)))) for (const f of fs) feats.set(f.id, f);
			refresh();
			if (pendingId && feats.has(pendingId)) { onpick(feats.get(pendingId)!); pendingId = ''; }
		} finally { loading = false; }
	}
	let pendingId = '';
	let lastLocate = -1;
	$effect(() => {
		const l = locate;
		if (!l || !map || l.n === lastLocate) return;
		lastLocate = l.n;
		pendingId = l.id;
		if (feats.has(l.id)) { onpick(feats.get(l.id)!); pendingId = ''; }
		marker?.remove(); marker = new maplibregl.Marker({ color: '#dc2626' }).setLngLat([l.lon, l.lat]).addTo(map);
		map.flyTo({ center: [l.lon, l.lat], zoom: 18, duration: 500 });
	});

	let lastFocus = -1;
	$effect(() => {
		(void overrides); (void selectedId);
		refresh();
	});
	$effect(() => {
		const f = focus;
		if (!f || !map || f.n === lastFocus) return;
		lastFocus = f.n;
		marker?.remove(); marker = new maplibregl.Marker({ color: '#1d4ed8' }).setLngLat([f.lon, f.lat]).addTo(map);
		const v = viewFor([], f);
		if (v && 'center' in v) map.flyTo({ center: v.center, zoom: 17, duration: 500 });
	});

	onMount(() => {
		if (!document.querySelector('link[data-maplibre-css]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = mapCss; l.dataset.maplibreCss = ''; document.head.append(l); }
		map = new maplibregl.Map({ container: el, center: MAP_CENTER, zoom: 12, style: BASEMAP_STYLE_URL });
		map.addControl(new maplibregl.NavigationControl(), 'top-right');
		map.on('load', () => {
			const m = map!;
			m.addSource('streets', { type: 'geojson', data: data() });
			const sel = ['==', ['get', 'sel'], 1] as maplibregl.ExpressionSpecification;
			m.addLayer({ id: 'st-poly', type: 'fill', source: 'streets', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': ['get', 'c'], 'fill-opacity': 0.4 } });
			m.addLayer({ id: 'st-poly-line', type: 'line', source: 'streets', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'line-color': (['case', sel, FOCUS_COLOR, ['get', 'c']] as maplibregl.ExpressionSpecification), 'line-width': (['case', sel, 4, 2] as maplibregl.ExpressionSpecification) } });
			m.addLayer({ id: 'st-line-hit', type: 'line', source: 'streets', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-width': 26, 'line-opacity': 0.01, 'line-color': '#000' } });
			m.addLayer({ id: 'st-line', type: 'line', source: 'streets', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round' }, paint: { 'line-color': (['case', sel, FOCUS_COLOR, ['get', 'c']] as maplibregl.ExpressionSpecification), 'line-width': (['case', sel, 9, 5] as maplibregl.ExpressionSpecification), 'line-opacity': 0.9 } });
			m.addLayer({ id: 'st-pt', type: 'circle', source: 'streets', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': ['get', 'c'], 'circle-radius': (['case', sel, 11, 7] as maplibregl.ExpressionSpecification), 'circle-stroke-width': 2, 'circle-stroke-color': (['case', sel, FOCUS_COLOR, '#fff'] as maplibregl.ExpressionSpecification) } });
			ready = true;
			loadView();
		});
		map.on('moveend', loadView);
		map.on('click', (e) => {
			const hit = map!.queryRenderedFeatures(e.point, { layers: ['st-line-hit', 'st-line', 'st-pt', 'st-poly'] })[0];
			const f = hit ? feats.get(String(hit.properties?.id)) : undefined;
			if (f) { onpick(f); return; }
			marker?.remove(); marker = new maplibregl.Marker({ color: '#1d4ed8' }).setLngLat(e.lngLat).addTo(map!);
			onarea(e.lngLat.lat, e.lngLat.lng);
		});
		for (const id of ['st-line-hit', 'st-pt', 'st-poly']) {
			map.on('mouseenter', id, () => (map!.getCanvas().style.cursor = 'pointer'));
			map.on('mouseleave', id, () => (map!.getCanvas().style.cursor = ''));
		}
		return () => map?.remove();
	});
</script>

<div class="map" bind:this={el}></div>
<p class="legend">
	<i style="background:#ea580c"></i>收费 <i style="background:#16a34a"></i>免费 <i style="background:#6b7280"></i>待核实 · 与前台同一套路边停车图层
	{#if zoom < MIN_ZOOM}<b>· 放大到 14 级以上才显示路边停车</b>{:else if loading}· 加载中…{/if}
</p>

<style>
	.map { height: min(60vh, 520px); border-radius: 0.5rem; border: 1px solid #e5e7eb; margin: 0.5rem 0; }
	.legend { font-size: 0.8rem; color: #6b7280; margin: 0; } i { display: inline-block; width: 1.4rem; height: 0.4rem; border-radius: 2px; margin: 0 0.2rem 0 0.6rem; vertical-align: middle; } b { color: #b45309; }
</style>
