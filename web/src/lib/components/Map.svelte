<script lang="ts">
	import { onMount } from 'svelte';
	import * as maplibregl from 'maplibre-gl';
	import 'maplibre-gl/dist/maplibre-gl.css';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
	maplibregl.setWorkerUrl(workerUrl);
	import { MAP_CENTER } from '$lib/config';
	import { FEE_COLOR, type Place } from '$lib/places';

	let { items, selectedId = null, onselect }: { items: Place[]; selectedId?: string | null; onselect: (id: string) => void } = $props();
	let el: HTMLDivElement;
	let map: maplibregl.Map | undefined;

	const geojson = (list: Place[]) => ({
		type: 'FeatureCollection' as const,
		features: list.map((p) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] }, properties: { id: p.id, fee: p.fee } }))
	});

	onMount(() => {
		map = new maplibregl.Map({
			container: el,
			center: MAP_CENTER,
			zoom: 11.5,
			style: {
				version: 8,
				// 开发用 OSM 栅格底图；上线改为 Protomaps PMTiles（见 config.ts）
				sources: { osm: { type: 'raster', tiles: ['https://tile.openstreetmap.org/{z}/{x}/{y}.png'], tileSize: 256, attribution: '© OpenStreetMap contributors' } },
				layers: [{ id: 'osm', type: 'raster', source: 'osm' }]
			}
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
		return () => map?.remove();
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
