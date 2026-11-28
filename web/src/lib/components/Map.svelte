<script lang="ts">
	import { onMount } from 'svelte';
	import * as maplibregl from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
	maplibregl.setWorkerUrl(workerUrl);
	import { Protocol } from 'pmtiles';
	import { layers, namedTheme } from 'protomaps-themes-base';
	import { MAP_CENTER, PMTILES_URL } from '$lib/config';
	import { FEE_COLOR, type Place } from '$lib/places';

	let { items, selectedId = null, onselect }: { items: Place[]; selectedId?: string | null; onselect: (id: string) => void } = $props();
	let el: HTMLDivElement;
	let map: maplibregl.Map | undefined;

	const geojson = (list: Place[]) => ({
		type: 'FeatureCollection' as const,
		features: list.map((p) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] }, properties: { id: p.id, fee: p.fee } }))
	});

	// 配置了 VITE_PMTILES_URL 用 Protomaps 矢量底图；否则用 OSM 栅格瓦片（仅开发）
	function baseStyle(): maplibregl.StyleSpecification {
		if (PMTILES_URL) {
			return {
				version: 8,
				glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
				sources: { protomaps: { type: 'vector', url: `pmtiles://${PMTILES_URL}`, attribution: '© OpenStreetMap contributors · Protomaps' } },
				layers: layers('protomaps', namedTheme('light'), { lang: 'fr' })
			};
		}
		return {
			version: 8,
			sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap contributors' } },
			layers: [{ id: 'osm', type: 'raster', source: 'osm' }]
		};
	}

	onMount(() => {
		const protocol = new Protocol();
		maplibregl.addProtocol('pmtiles', protocol.tile);
		map = new maplibregl.Map({
			container: el,
			center: MAP_CENTER,
			zoom: 11.5,
			style: baseStyle()
		});
		map.addControl(new maplibregl.NavigationControl(), 'top-right');
		map.on('load', () => {
			map!.addSource('places', { type: 'geojson', data: geojson(items) });
			map!.addLayer({
				id: 'places', type: 'circle', source: 'places',
				paint: {
					'circle-radius': ['case', ['==', ['get', 'id'], selectedId ?? ''], 11, 7],
					'circle-color': ['match', ['get', 'fee'], 'free', FEE_COLOR.free, 'conditional', FEE_COLOR.conditional, 'paid', FEE_COLOR.paid, FEE_COLOR.unknown],
					'circle-stroke-width': 2, 'circle-stroke-color': '#fff'
				}
			});
			map!.on('click', 'places', (e) => { const id = e.features?.[0]?.properties?.id; if (id) onselect(id); });
			map!.on('mouseenter', 'places', () => (map!.getCanvas().style.cursor = 'pointer'));
			map!.on('mouseleave', 'places', () => (map!.getCanvas().style.cursor = ''));
		});
		return () => {
			map?.remove();
			maplibregl.removeProtocol('pmtiles');
		};
	});

	$effect(() => {
		const src = map?.getSource('places') as maplibregl.GeoJSONSource | undefined;
		src?.setData(geojson(items));
	});
	$effect(() => {
		if (map?.getLayer('places')) map.setPaintProperty('places', 'circle-radius', ['case', ['==', ['get', 'id'], selectedId ?? ''], 11, 7]);
	});
</script>

<div bind:this={el} class="map"></div>

<style>
	.map { position: absolute; inset: 0; }
</style>
