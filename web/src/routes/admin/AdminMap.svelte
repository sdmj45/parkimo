<script lang="ts">
	import { onMount } from 'svelte';
	import * as maplibregl from 'maplibre-gl';
	import mapCss from 'maplibre-gl/dist/maplibre-gl.css?url';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
	maplibregl.setWorkerUrl(workerUrl);
	import type { Feature, FeatureCollection, Geometry } from 'geojson';
	import { viewFor, type Focus } from './mapView';
	import { BASEMAP_STYLE_URL, MAP_CENTER } from '$lib/config';

	export type MapSeg = { id: number; fee: string; status: string; o_fee: string | null; o_status: string | null; o_parking: string | null; geom: string | null; lat: number | null; lon: number | null };
	let { segs, selected, focus = null, onpick, onarea }: { segs: MapSeg[]; selected: number | null; focus?: Focus | null; onpick: (id: number) => void; onarea: (lat: number, lon: number) => void } = $props();

	let el: HTMLDivElement;
	let map: maplibregl.Map | undefined;
	let ready = false;
	let marker: maplibregl.Marker | undefined;

	function color(s: MapSeg) {
		if ((s.o_status ?? s.status) === 'review' || s.o_parking === 'no') return '#9ca3af';
		return (s.o_fee ?? s.fee) === 'paid' ? '#d97706' : '#16a34a';
	}
	function data(): FeatureCollection {
		const features = segs.flatMap((s): Feature[] => {
			const props = { id: s.id, c: color(s), sel: s.id === selected ? 1 : 0 };
			let line: number[][] | null = null;
			try { line = s.geom ? JSON.parse(s.geom) : null; } catch { line = null; }
			if (line && line.length > 1) return [{ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: line } }];
			if (s.lat != null && s.lon != null) return [{ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: [s.lon, s.lat] } }];
			return [];
		});
		return { type: 'FeatureCollection', features };
	}
	function fit() {
		if (!map) return;
		const pts: [number, number][] = [];
		for (const f of data().features) {
			const g = f.geometry as Geometry;
			const cs = (g.type === 'LineString' ? g.coordinates : g.type === 'Point' ? [g.coordinates] : []) as [number, number][];
			pts.push(...cs);
		}
		const v = viewFor(pts, focus);
		if (!v) return;
		if ('bounds' in v) map.fitBounds(v.bounds, { padding: 60, maxZoom: 18, duration: 400 });
		else map.flyTo({ center: v.center, zoom: v.zoom, duration: 500 });
	}
	let lastKey = '';
	$effect(() => {
		const d = data();
		(void selected);
		const f = focus;
		if (!map || !ready) return;
		(map.getSource('segs') as maplibregl.GeoJSONSource).setData(d);
		const key = `${f?.n ?? 0}|${segs.map((x) => x.id).join(',')}`;
		if (key !== lastKey) {
			lastKey = key;
			if (f) { marker?.remove(); marker = new maplibregl.Marker({ color: '#1d4ed8' }).setLngLat([f.lon, f.lat]).addTo(map); }
			fit();
		}
	});

	onMount(() => {
		if (!document.querySelector('link[data-maplibre-css]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = mapCss; l.dataset.maplibreCss = ''; document.head.append(l); }
		map = new maplibregl.Map({ container: el, center: MAP_CENTER, zoom: 12, style: BASEMAP_STYLE_URL });
		map.addControl(new maplibregl.NavigationControl(), 'top-right');
		map.on('load', () => {
			map!.addSource('segs', { type: 'geojson', data: data() });
			map!.addLayer({ id: 'seg-hit', type: 'line', source: 'segs', filter: ['==', ['geometry-type'], 'LineString'], paint: { 'line-width': 26, 'line-opacity': 0.01, 'line-color': '#000' } });
			map!.addLayer({ id: 'seg-line', type: 'line', source: 'segs', filter: ['==', ['geometry-type'], 'LineString'], layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'c'], 'line-width': ['case', ['==', ['get', 'sel'], 1], 9, 5], 'line-opacity': 0.9 } });
			map!.addLayer({ id: 'seg-pt', type: 'circle', source: 'segs', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-color': ['get', 'c'], 'circle-radius': ['case', ['==', ['get', 'sel'], 1], 11, 7], 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } });
			ready = true;
			(map!.getSource('segs') as maplibregl.GeoJSONSource).setData(data());
			fit();
		});
		map.on('click', (e) => {
			const hit = map!.queryRenderedFeatures(e.point, { layers: ['seg-hit', 'seg-line', 'seg-pt'] })[0];
			if (hit) { onpick(Number(hit.properties?.id)); return; }
			marker?.remove();
			marker = new maplibregl.Marker({ color: '#1d4ed8' }).setLngLat(e.lngLat).addTo(map!);
			onarea(e.lngLat.lat, e.lngLat.lng);
		});
		for (const id of ['seg-hit', 'seg-pt']) {
			map.on('mouseenter', id, () => (map!.getCanvas().style.cursor = 'pointer'));
			map.on('mouseleave', id, () => (map!.getCanvas().style.cursor = ''));
		}
		return () => map?.remove();
	});
</script>

<div class="map" bind:this={el}></div>
<p class="legend"><i style="background:#d97706"></i>收费 <i style="background:#16a34a"></i>免费 <i style="background:#9ca3af"></i>待核实/无停车位 · 点路段选中并修改；点空白处查看该处附近路段</p>

<style>
	.map { height: min(55vh, 460px); border-radius: 0.5rem; border: 1px solid #e5e7eb; margin: 0.5rem 0; }
	.legend { font-size: 0.8rem; color: #6b7280; margin: 0; } i { display: inline-block; width: 1.4rem; height: 0.4rem; border-radius: 2px; margin: 0 0.2rem 0 0.6rem; vertical-align: middle; }
</style>
