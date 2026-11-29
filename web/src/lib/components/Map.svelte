<script lang="ts">
	import { feature } from '$lib/features';
	import { lastView, saveView } from '$lib/local';
	import { onMount } from 'svelte';
	import * as maplibregl from 'maplibre-gl';
	import mapCss from 'maplibre-gl/dist/maplibre-gl.css?url';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
	maplibregl.setWorkerUrl(workerUrl);
	import { Protocol } from 'pmtiles';
	import { layers, namedTheme } from 'protomaps-themes-base';
	import { BASEMAP_STYLE_URL, MAP_CENTER, PMTILES_URL } from '$lib/config';
	import type { Place } from '$lib/places';
	import { addParkingIcons, addPlaceLayers, bindClusterZoom, feeOf, kindOf, setSelected } from '$lib/mapIcons';
	import { LAYERS, LAYER_COLOR, LAYER_MIN_ZOOM, STREET_LINE_ZOOM, STREET_COLOR, cellsFor, loadCell, toGeoJSON, toLines, type LayerName, type LayerFeature } from '$lib/layers';

	let { items, selectedId = null, onselect, activeLayers = [], satellite = false, onlayerselect, onzoom, onbounds, dest = null }: { dest?: [number, number] | null; items: Place[]; selectedId?: string | null; onselect: (id: string) => void; activeLayers?: LayerName[]; satellite?: boolean; onlayerselect?: (layer: LayerName, f: LayerFeature) => void; onzoom?: (z: number) => void; onbounds?: (b: [number, number, number, number], zoom: number) => void } = $props();
	let ready = false;
	const loaded: Record<string, Map<string, LayerFeature>> = { ev: new Map(), pmr: new Map(), delivery: new Map(), street: new Map() };

	async function refreshLayers() {
		if (!map || !ready) return;
		onzoom?.(map.getZoom());
		{ const bb = map.getBounds(); onbounds?.([bb.getWest(), bb.getSouth(), bb.getEast(), bb.getNorth()], map.getZoom()); }
		if (map.getZoom() < LAYER_MIN_ZOOM) return;
		const b = map.getBounds();
		for (const l of activeLayers) {
			for (const key of await cellsFor(l, [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()])) {
				for (const f of await loadCell(l, key)) loaded[l].set(f.id, f);
			}
			const all = [...loaded[l].values()];
			(map.getSource('layer-' + l) as maplibregl.GeoJSONSource | undefined)?.setData(toGeoJSON(all));
			if (l === 'street') (map.getSource('layer-street-line') as maplibregl.GeoJSONSource | undefined)?.setData(toLines(all));
		}
	}
	let el: HTMLDivElement;
	let map: maplibregl.Map | undefined;

	const geojson = (list: Place[]) => ({
		type: 'FeatureCollection' as const,
		features: list.map((p) => ({ type: 'Feature' as const, geometry: { type: 'Point' as const, coordinates: [p.lon, p.lat] }, properties: { id: p.id, fee: feeOf(p.fee), kind: kindOf(p.type) } }))
	});

	// 配置了 VITE_PMTILES_URL 用自托管 Protomaps 矢量底图；否则用 OpenFreeMap 的样式（URL，含字体、图标、署名）
	function baseStyle(): maplibregl.StyleSpecification | string {
		if (!PMTILES_URL) return BASEMAP_STYLE_URL;
		return {
			version: 8,
			glyphs: 'https://protomaps.github.io/basemaps-assets/fonts/{fontstack}/{range}.pbf',
			sources: { protomaps: { type: 'vector', url: `pmtiles://${PMTILES_URL}`, attribution: '© OpenStreetMap contributors · Protomaps' } },
			layers: layers('protomaps', namedTheme('light'), { lang: 'fr' })
		};
	}

	onMount(() => {
		// 地图样式表随地图一起延后加载，避免它阻塞首屏渲染
		if (!document.querySelector('link[data-maplibre-css]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = mapCss; l.dataset.maplibreCss = ''; document.head.append(l); }
		const start = feature('remember') ? lastView() : null;
		const protocol = new Protocol();
		maplibregl.addProtocol('pmtiles', protocol.tile);
		map = new maplibregl.Map({
			container: el,
			center: start ? [start.lng, start.lat] : MAP_CENTER,
			zoom: start ? start.zoom : 11.5,
			style: baseStyle()
		});
		map.addControl(new maplibregl.NavigationControl(), 'top-right');
		map.on('load', () => {
			addParkingIcons(map!, Math.min(2, Math.ceil(window.devicePixelRatio || 1)));
			map!.addSource('places', { type: 'geojson', data: geojson(items), cluster: true, clusterRadius: 45, clusterMaxZoom: 12 });
			addPlaceLayers(map!, 'places', selectedId);
			bindClusterZoom(map!, 'places');
			// 路边停车路段（放大后画线）：绿=免费，橙=收费，灰=待核实
			map!.addSource('layer-street-line', { type: 'geojson', data: toLines([]) });
			map!.addLayer({ id: 'layer-street-line', type: 'line', source: 'layer-street-line', minzoom: STREET_LINE_ZOOM,
				layout: { visibility: activeLayers.includes('street') ? 'visible' : 'none', 'line-cap': 'round' },
				paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 4, 18, 8], 'line-opacity': 0.85,
					'line-color': ['match', ['get', 'f'], 'free', STREET_COLOR.free, 'paid', STREET_COLOR.paid, STREET_COLOR.unknown] } }, 'places-clusters');
			map!.on('click', 'layer-street-line', (e) => { const f = e.features?.[0]; if (f) { e.originalEvent.cancelBubble = true; onlayerselect?.('street', f.properties as unknown as LayerFeature); } });
			map!.on('mouseenter', 'layer-street-line', () => (map!.getCanvas().style.cursor = 'pointer'));
			map!.on('mouseleave', 'layer-street-line', () => (map!.getCanvas().style.cursor = ''));
			for (const l of LAYERS) {
				map!.addSource('layer-' + l, { type: 'geojson', data: toGeoJSON([]) });
				map!.addLayer({ id: 'layer-' + l, type: 'circle', source: 'layer-' + l, layout: { visibility: activeLayers.includes(l) ? 'visible' : 'none' }, ...(l === 'street' ? { maxzoom: STREET_LINE_ZOOM } : {}),
					paint: { 'circle-radius': l === 'ev' ? 6 : 4.5, 'circle-color': LAYER_COLOR[l], 'circle-stroke-width': 1.5, 'circle-stroke-color': '#fff' } }, 'places-clusters');
				map!.on('click', 'layer-' + l, (e) => { const f = e.features?.[0]; if (f) { e.originalEvent.cancelBubble = true; onlayerselect?.(l, f.properties as unknown as LayerFeature); } });
			}
			ready = true;
			map!.on('moveend', refreshLayers);
			if (feature('remember')) map!.on('moveend', () => { const c = map!.getCenter(); saveView({ lng: c.lng, lat: c.lat, zoom: map!.getZoom() }); });
			refreshLayers();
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
		const data = geojson(items); // 先读取 items 以建立依赖（map 未就绪时可选链会跳过参数求值）
		const src = map?.getSource('places') as maplibregl.GeoJSONSource | undefined;
		src?.setData(data);
	});
	$effect(() => {
		const act = activeLayers; // 先读取以建立依赖
		if (!map || !ready) return;
		for (const l of LAYERS) if (map.getLayer('layer-' + l)) map.setLayoutProperty('layer-' + l, 'visibility', act.includes(l) ? 'visible' : 'none');
		if (map.getLayer('layer-street-line')) map.setLayoutProperty('layer-street-line', 'visibility', act.includes('street') ? 'visible' : 'none');
		refreshLayers();
	});
	let destMarker: maplibregl.Marker | undefined;
	$effect(() => {
		const d = dest; // 先读取以建立依赖
		destMarker?.remove(); destMarker = undefined;
		if (!map || !d) return;
		destMarker = new maplibregl.Marker({ color: '#1d4ed8' }).setLngLat([d[1], d[0]]).addTo(map);
		map.flyTo({ center: [d[1], d[0]], zoom: Math.max(map.getZoom(), 15.5) });
	});
	$effect(() => {
		const sel = selectedId; // 先读取以建立依赖
		if (map && ready) setSelected(map, 'places', sel);
	});
</script>

<div bind:this={el} class="map"></div>

<style>
	.map { position: absolute; inset: 0; }
</style>
