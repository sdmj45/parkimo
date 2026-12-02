<script lang="ts">
	import { feature } from '$lib/features';
	import { lastView, saveView } from '$lib/local';
	import { onMount } from 'svelte';
	import type { Geometry } from 'geojson';
	import * as maplibregl from 'maplibre-gl';
	import mapCss from 'maplibre-gl/dist/maplibre-gl.css?url';
	import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
	maplibregl.setWorkerUrl(workerUrl);
	import { Protocol } from 'pmtiles';
	import { layers, namedTheme } from 'protomaps-themes-base';
	import { BASEMAP_STYLE_URL, MAP_CENTER, PMTILES_URL } from '$lib/config';
	import type { Place } from '$lib/places';
	import { addParkingIcons, addPlaceLayers, bindClusterZoom, feeOf, kindOf, setSelected } from '$lib/mapIcons';
	import { LAYERS, LAYER_COLOR, LAYER_MIN_ZOOM, STREET_LINE_ZOOM, STREET_COLOR, FOCUS_COLOR, cellsFor, loadCell, circlePolygon, circleBounds, toGeoJSON, toLines, toPolygons, type LayerName, type LayerFeature } from '$lib/layers';

	let { items, selectedId = null, onselect, activeLayers = [], satellite = false, onlayerselect, onzoom, onbounds, dest = null, me = null, follow = false, onunfollow, onbackground, focus = null, onstreetcount, plan = null }: { plan?: { c: [number, number]; r: number } | null; onstreetcount?: (n: number, c: [number, number]) => void; focus?: Geo | null; onbackground?: () => void; me?: [number, number] | null; follow?: boolean; onunfollow?: () => void; dest?: [number, number] | null; items: Place[]; selectedId?: string | null; onselect: (id: string) => void; activeLayers?: LayerName[]; satellite?: boolean; onlayerselect?: (layer: LayerName, f: LayerFeature, geometry?: Geo) => void; onzoom?: (z: number) => void; onbounds?: (b: [number, number, number, number], zoom: number) => void } = $props();
	type Geo = Geometry;
	let ready = $state(false); // 响应式：地图样式加载完成后，依赖它的 effect 会重新执行（否则在加载完成前搜索会丢掉范围圈和街段）
	const loaded: Record<string, Map<string, LayerFeature>> = { ev: new Map(), pmr: new Map(), delivery: new Map(), street: new Map() };

	// 规划视图下路边街段不受图层开关和缩放级别限制
	const withStreet = (): LayerName[] => (plan && !activeLayers.includes('street') ? [...activeLayers, 'street'] : activeLayers);
	async function refreshLayers() {
		if (!map || !ready) return;
		onzoom?.(map.getZoom());
		{ const bb = map.getBounds(); onbounds?.([bb.getWest(), bb.getSouth(), bb.getEast(), bb.getNorth()], map.getZoom()); }
		if (map.getZoom() < LAYER_MIN_ZOOM) { onstreetcount?.(-1, [0, 0]); return; }
		const b = map.getBounds();
		for (const l of withStreet()) {
			for (const key of await cellsFor(l, [b.getWest(), b.getSouth(), b.getEast(), b.getNorth()])) {
				for (const f of await loadCell(l, key)) loaded[l].set(f.id, f);
			}
			const all = [...loaded[l].values()];
			(map.getSource('layer-' + l) as maplibregl.GeoJSONSource | undefined)?.setData(toGeoJSON(all));
			if (l === 'street') (map.getSource('layer-street-line') as maplibregl.GeoJSONSource | undefined)?.setData(toLines(all));
			if (l === 'street') (map.getSource('layer-street-poly') as maplibregl.GeoJSONSource | undefined)?.setData(toPolygons(all));
			if (l === 'street') {
				const n = map.getZoom() < 16 ? -1 : all.filter((f) => !f.i && f.x >= b.getWest() && f.x <= b.getEast() && f.y >= b.getSouth() && f.y <= b.getNorth()).length;
				const c = map.getCenter();
				onstreetcount?.(n, [c.lat, c.lng]);
			}
		}
		if (!withStreet().includes('street')) onstreetcount?.(-1, [0, 0]);
	}
	// 隐藏底图自带的停车 POI（蓝色方块 P）：它们不可点击，容易和我们自己的数据混淆
	function hideBasemapParking(m: maplibregl.Map) {
		for (const l of m.getStyle().layers ?? []) {
			if (!('source-layer' in l) || l['source-layer'] !== 'poi') continue;
			const old = (l as { filter?: unknown }).filter;
			try { m.setFilter(l.id, old ? ['all', old as never, ['!=', ['get', 'class'], 'parking']] : ['!=', ['get', 'class'], 'parking']); } catch { /* 旧式过滤器写法不兼容时保留原样 */ }
		}
	}
	// 选中后：高亮并把它居中到抽屉上方的可见区域
	function applyFocus() {
		if (!map || !ready) return;
		(map.getSource('focus') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: focus ? [{ type: 'Feature', geometry: focus, properties: {} }] : [] });
		if (!focus) return;
		const pts: number[][] = [];
		const walk = (c: unknown) => { if (Array.isArray(c) && typeof c[0] === 'number') pts.push(c as number[]); else if (Array.isArray(c)) c.forEach(walk); };
		walk((focus as { coordinates?: unknown }).coordinates);
		if (!pts.length) return;
		const lng = pts.reduce((a, p) => a + p[0], 0) / pts.length, lat = pts.reduce((a, p) => a + p[1], 0) / pts.length;
		// 不用 padding（会一直留着偏移）：把目标点放在可见区域（抽屉上方）中心 = 视图中心下移
		const z = Math.max(map.getZoom(), 17), h = map.getContainer().clientHeight;
		const mp = maplibregl.MercatorCoordinate.fromLngLat([lng, lat]);
		const worldPx = 512 * 2 ** z, dy = (h * 0.19) / worldPx;
		const c = new maplibregl.MercatorCoordinate(mp.x, mp.y + dy, 0).toLngLat();
		map.easeTo({ center: c, zoom: z, duration: 500 });
		map.easeTo({ center: [lng, lat], zoom: Math.max(map.getZoom(), 17), padding: { top: 0, left: 0, right: 0, bottom: Math.round(h * 0.38) }, duration: 500 });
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
			style: baseStyle(),
			attributionControl: false
		});
		map.addControl(new maplibregl.AttributionControl({ compact: true }), 'top-right');
		if (!matchMedia('(pointer: coarse)').matches) map.addControl(new maplibregl.NavigationControl(), 'top-right'); // 触屏用双指缩放，不放按钮，避免挡住筛选按钮
		// 端到端测试读取镜头；不放在 load 里，样式加载完成前发生的移动（先搜索后加载）也要记录
		const cam = () => { const c = map!.getCenter(); map!.getContainer().dataset.camera = `${map!.getZoom().toFixed(2)}|${c.lng.toFixed(5)}|${c.lat.toFixed(5)}`; };
		map.on('moveend', cam); cam();
		map.on('load', () => {
			addParkingIcons(map!, Math.min(2, Math.ceil(window.devicePixelRatio || 1)));
			map!.addSource('places', { type: 'geojson', data: geojson(items), cluster: true, clusterRadius: 45, clusterMaxZoom: 12 });
			addPlaceLayers(map!, 'places', selectedId);
			bindClusterZoom(map!, 'places');
			// 路边停车路段（放大后画线）：绿=免费，橙=收费，灰=待核实
			map!.addSource('layer-street-line', { type: 'geojson', data: toLines([]) });
			map!.addLayer({ id: 'layer-street-line', type: 'line', source: 'layer-street-line', minzoom: STREET_LINE_ZOOM, filter: ['all', ['!', ['has', 'i']], ['!', ['has', 'pt']], ['in', ['get', 'f'], ['literal', ['free', 'paid']]]],
				layout: { visibility: activeLayers.includes('street') ? 'visible' : 'none', 'line-cap': 'round' },
				paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 4, 18, 8], 'line-opacity': 0.85,
					'line-color': ['match', ['get', 'f'], 'free', STREET_COLOR.free, 'paid', STREET_COLOR.paid, STREET_COLOR.unknown] } }, 'places-clusters');
			// 待核实（没有收费信息）：灰色虚线
			map!.addLayer({ id: 'layer-street-unk', type: 'line', source: 'layer-street-line', minzoom: STREET_LINE_ZOOM, filter: ['all', ['!', ['has', 'i']], ['!', ['has', 'pt']], ['!', ['in', ['get', 'f'], ['literal', ['free', 'paid']]]]],
				layout: { visibility: activeLayers.includes('street') ? 'visible' : 'none', 'line-cap': 'butt' },
				paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 4, 18, 8], 'line-opacity': 0.9, 'line-color': STREET_COLOR.unknown, 'line-dasharray': [2, 2] } }, 'places-clusters');
			map!.on('click', 'layer-street-unk', (e) => { const f = e.features?.[0]; if (f) { e.originalEvent.cancelBubble = true; onlayerselect?.('street', f.properties as unknown as LayerFeature, f.geometry); } });
			// 收费但只管街的一部分（分段未能按段画出）：橙色虚线，卡片写"收费（分段，以现场标志为准）"
			map!.addLayer({ id: 'layer-street-line-part', type: 'line', source: 'layer-street-line', minzoom: STREET_LINE_ZOOM, filter: ['all', ['!', ['has', 'i']], ['has', 'pt']],
				layout: { visibility: activeLayers.includes('street') ? 'visible' : 'none', 'line-cap': 'butt' },
				paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 15, 4, 18, 8], 'line-opacity': 0.8, 'line-color': STREET_COLOR.paid, 'line-dasharray': [2, 1.5] } }, 'places-clusters');
			for (const id of ['layer-street-line-part']) {
				map!.on('click', id, (e) => { const f = e.features?.[0]; if (f) { e.originalEvent.cancelBubble = true; onlayerselect?.('street', f.properties as unknown as LayerFeature, f.geometry); } });
				map!.on('mouseenter', id, () => (map!.getCanvas().style.cursor = 'pointer'));
				map!.on('mouseleave', id, () => (map!.getCanvas().style.cursor = ''));
			}
			// 推断层：市镇有收费区范围数据时，收费区外的居住类道路（≥16 级）画浅色虚线，"可能免费，待核实"
			map!.addLayer({ id: 'layer-street-infer', type: 'line', source: 'layer-street-line', minzoom: 16, filter: ['has', 'i'],
				layout: { visibility: activeLayers.includes('street') ? 'visible' : 'none', 'line-cap': 'butt' },
				paint: { 'line-width': ['interpolate', ['linear'], ['zoom'], 16, 3, 19, 6], 'line-opacity': 0.9, 'line-color': STREET_COLOR.infer, 'line-dasharray': [2, 2] } }, 'places-clusters');
			map!.addLayer({ id: 'layer-street-infer-hit', type: 'line', source: 'layer-street-line', minzoom: 16, filter: ['has', 'i'], layout: { visibility: activeLayers.includes('street') ? 'visible' : 'none' }, paint: { 'line-width': 24, 'line-opacity': 0.01, 'line-color': '#000' } }, 'places-clusters');
			for (const id of ['layer-street-infer', 'layer-street-infer-hit']) map!.on('click', id, (e) => { const f = e.features?.[0]; if (f) { e.originalEvent.cancelBubble = true; onlayerselect?.('street', f.properties as unknown as LayerFeature, f.geometry); } });
			// 路边停车面（parking=lane/street_side 的面）：放大后画彩色多边形，样式与线段一致
			map!.addSource('layer-street-poly', { type: 'geojson', data: toPolygons([]) });
			const sc = ['match', ['get', 'f'], 'free', STREET_COLOR.free, 'paid', STREET_COLOR.paid, STREET_COLOR.unknown] as maplibregl.ExpressionSpecification;
			const vis = activeLayers.includes('street') ? 'visible' : 'none';
			map!.addLayer({ id: 'layer-street-poly', type: 'fill', source: 'layer-street-poly', minzoom: STREET_LINE_ZOOM, layout: { visibility: vis }, paint: { 'fill-color': sc, 'fill-opacity': 0.4 } }, 'places-clusters');
			map!.addLayer({ id: 'layer-street-poly-line', type: 'line', source: 'layer-street-poly', minzoom: STREET_LINE_ZOOM, layout: { visibility: vis }, paint: { 'line-color': sc, 'line-width': 2, 'line-opacity': 0.9 } }, 'places-clusters');
			map!.on('click', 'layer-street-poly', (e) => { const f = e.features?.[0]; if (f) { e.originalEvent.cancelBubble = true; onlayerselect?.('street', f.properties as unknown as LayerFeature, f.geometry); } });
			map!.on('mouseenter', 'layer-street-poly', () => (map!.getCanvas().style.cursor = 'pointer'));
			map!.on('mouseleave', 'layer-street-poly', () => (map!.getCanvas().style.cursor = ''));
			// 透明的粗线专门接收点击（手指点不准细线）
			map!.addLayer({ id: 'layer-street-line-hit', type: 'line', source: 'layer-street-line', minzoom: STREET_LINE_ZOOM, filter: ['!', ['has', 'i']], layout: { visibility: vis, 'line-cap': 'round' }, paint: { 'line-width': 28, 'line-opacity': 0.01, 'line-color': '#000' } }, 'places-clusters');
			map!.addLayer({ id: 'layer-street-poly-hit', type: 'line', source: 'layer-street-poly', minzoom: STREET_LINE_ZOOM, layout: { visibility: vis }, paint: { 'line-width': 20, 'line-opacity': 0.01, 'line-color': '#000' } }, 'places-clusters');
			for (const id of ['layer-street-line-hit', 'layer-street-poly-hit']) {
				map!.on('click', id, (e) => { const f = e.features?.[0]; if (f) { e.originalEvent.cancelBubble = true; onlayerselect?.('street', f.properties as unknown as LayerFeature, f.geometry); } });
				map!.on('mouseenter', id, () => (map!.getCanvas().style.cursor = 'pointer'));
				map!.on('mouseleave', id, () => (map!.getCanvas().style.cursor = ''));
			}
			map!.on('click', 'layer-street-line', (e) => { const f = e.features?.[0]; if (f) { e.originalEvent.cancelBubble = true; onlayerselect?.('street', f.properties as unknown as LayerFeature, f.geometry); } });
			map!.on('mouseenter', 'layer-street-line', () => (map!.getCanvas().style.cursor = 'pointer'));
			map!.on('mouseleave', 'layer-street-line', () => (map!.getCanvas().style.cursor = ''));
			for (const l of LAYERS) {
				map!.addSource('layer-' + l, { type: 'geojson', data: toGeoJSON([]) });
				if (l === 'street') continue; // 路边车位低缩放不画点（巴黎一万多个点会铺满地图），15 级起用线/面/点
				map!.addLayer({ id: 'layer-' + l, type: 'circle', source: 'layer-' + l, layout: { visibility: activeLayers.includes(l) ? 'visible' : 'none' },
					paint: { 'circle-radius': l === 'ev' ? 8 : 7, 'circle-color': LAYER_COLOR[l], 'circle-stroke-width': 1.5, 'circle-stroke-color': '#fff' } }, 'places-clusters');
				map!.on('click', 'layer-' + l, (e) => { const f = e.features?.[0]; if (f) { e.originalEvent.cancelBubble = true; onlayerselect?.(l, f.properties as unknown as LayerFeature, f.geometry); } });
			}
			// 路边停车里没有路段形状的点（面/节点）在放大后仍要显示、可点击；有形状的由上面的线承担
			map!.addLayer({ id: 'layer-street-pt', type: 'circle', source: 'layer-street', minzoom: STREET_LINE_ZOOM, filter: ['!', ['has', 'hl']],
				layout: { visibility: activeLayers.includes('street') ? 'visible' : 'none' },
				paint: { 'circle-radius': ['interpolate', ['linear'], ['zoom'], 15, 6, 19, 10], 'circle-color': ['match', ['get', 'f'], 'free', STREET_COLOR.free, 'paid', STREET_COLOR.paid, STREET_COLOR.unknown], 'circle-stroke-width': 2, 'circle-stroke-color': '#fff' } }, 'places-clusters');
			map!.on('click', 'layer-street-pt', (e) => { const f = e.features?.[0]; if (f) { e.originalEvent.cancelBubble = true; onlayerselect?.('street', f.properties as unknown as LayerFeature, f.geometry); } });
			map!.on('mouseenter', 'layer-street-pt', () => (map!.getCanvas().style.cursor = 'pointer'));
			map!.on('mouseleave', 'layer-street-pt', () => (map!.getCanvas().style.cursor = ''));
			// 规划视图的范围圈
			map!.addSource('plan-circle', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
			map!.addLayer({ id: 'plan-circle-fill', type: 'fill', source: 'plan-circle', paint: { 'fill-color': '#1d4ed8', 'fill-opacity': 0.04 } }, 'places-clusters');
			map!.addLayer({ id: 'plan-circle-line', type: 'line', source: 'plan-circle', paint: { 'line-color': '#1d4ed8', 'line-width': 2, 'line-opacity': 0.7, 'line-dasharray': [3, 2] } }, 'places-clusters');
			// 选中项高亮：品红描边/光圈（避开免费绿、收费橙、定位蓝点）（线、面、点都可）
			map!.addSource('focus', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
			map!.addLayer({ id: 'focus-fill', type: 'fill', source: 'focus', filter: ['==', ['geometry-type'], 'Polygon'], paint: { 'fill-color': FOCUS_COLOR, 'fill-opacity': 0.2 } });
			map!.addLayer({ id: 'focus-halo', type: 'line', source: 'focus', filter: ['!=', ['geometry-type'], 'Point'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#fff', 'line-width': 9, 'line-opacity': 0.9 } });
			map!.addLayer({ id: 'focus-line', type: 'line', source: 'focus', filter: ['!=', ['geometry-type'], 'Point'], layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': FOCUS_COLOR, 'line-width': 5 } });
			map!.addLayer({ id: 'focus-pt', type: 'circle', source: 'focus', filter: ['==', ['geometry-type'], 'Point'], paint: { 'circle-radius': 20, 'circle-color': FOCUS_COLOR, 'circle-opacity': 0.2, 'circle-stroke-width': 3, 'circle-stroke-color': FOCUS_COLOR } });
			hideBasemapParking(map!);
			applyFocus();
			ready = true;
			map!.on('dragstart', (e) => { if (e.originalEvent) onunfollow?.(); });
			map!.on('moveend', refreshLayers);
			// 软键盘收起、屏幕旋转等改变容器尺寸时，如果用户还没动过地图，就按新尺寸重新取景
			map!.on('resize', () => { if (fitted) fitPlan(fitted, false); });
			map!.on('movestart', (e) => { if (e.originalEvent) fitted = null; });
			if (feature('remember')) map!.on('moveend', () => { const c = map!.getCenter(); saveView({ lng: c.lng, lat: c.lat, zoom: map!.getZoom() }); });
			refreshLayers();
			// 点在空白处：通知页面收起面板/卡片
			map!.on('click', (e) => {
				const box: [maplibregl.PointLike, maplibregl.PointLike] = [[e.point.x - 8, e.point.y - 8], [e.point.x + 8, e.point.y + 8]];
				const ids = ['places', 'places-clusters', 'layer-street-line', 'layer-street-line-part', 'layer-street-unk', 'layer-street-infer', 'layer-street-infer-hit', 'layer-street-line-hit', 'layer-street-poly', 'layer-street-poly-hit', 'layer-street-pt', ...LAYERS.map((l) => 'layer-' + l)].filter((i) => map!.getLayer(i));
				if (!map!.queryRenderedFeatures(box, { layers: ids }).length) onbackground?.();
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
		const data = geojson(items); // 先读取 items 以建立依赖（map 未就绪时可选链会跳过参数求值）
		const src = map?.getSource('places') as maplibregl.GeoJSONSource | undefined;
		src?.setData(data);
	});
	const STREET_IDS = ['layer-street-line', 'layer-street-line-part', 'layer-street-unk', 'layer-street-infer', 'layer-street-infer-hit', 'layer-street-line-hit', 'layer-street-pt', 'layer-street-poly', 'layer-street-poly-line', 'layer-street-poly-hit'];
	$effect(() => {
		const pl = plan, act = withStreet(), rd = ready; // 先读取以建立依赖
		if (!map || !rd) return;
		for (const l of LAYERS) if (map.getLayer('layer-' + l)) map.setLayoutProperty('layer-' + l, 'visibility', act.includes(l) ? 'visible' : 'none');
		for (const id of STREET_IDS) if (map.getLayer(id)) {
			map.setLayoutProperty(id, 'visibility', act.includes('street') ? 'visible' : 'none');
			map.setLayerZoomRange(id, pl ? 0 : id.startsWith('layer-street-infer') ? 16 : STREET_LINE_ZOOM, 24); // 规划视图里任何缩放都画
		}
		refreshLayers();
	});
	let destMarker: maplibregl.Marker | undefined;
	// 规划视图的取景：整个范围圈放进"抽屉以外"的可见区域；用容器自身尺寸计算（不用 innerHeight，软键盘弹出时它会变）
	let fitted: { c: [number, number]; r: number } | null = null; // 当前取景对应的规划；用户手动移动地图后置空
	function fitPlan(pl: { c: [number, number]; r: number }, animate = true) {
		if (!map) return;
		const el = map.getContainer(), h = el.clientHeight, w = el.clientWidth;
		const wide = innerWidth >= 1000; // 宽屏：抽屉在左侧；窄屏和中等宽度：抽屉盖住底部
		const padding = wide ? { top: 40, left: Math.min(640, Math.round(w * 0.5)) + 24, right: 60, bottom: 40 } : { top: 40, left: 24, right: 24, bottom: Math.round(h * 0.46) };
		const b = circleBounds(pl.c, pl.r);
		const bounds: [[number, number], [number, number]] = [[b[0], b[1]], [b[2], b[3]]];
		const cam = map.cameraForBounds(bounds, { padding, maxZoom: 17.5 });
		const minZ = pl.r >= 1000 ? 13 : 14; // 取景放不下（容器太小等）或缩得太小时，退回到固定缩放，保证目的地和范围圈就在眼前
		fitted = pl;
		if (!cam || cam.zoom == null || cam.zoom < minZ) {
			map.easeTo({ center: [pl.c[1], pl.c[0]], zoom: pl.r >= 1000 ? 14.5 : pl.r <= 300 ? 16 : 15.5, offset: [0, wide ? 0 : -Math.round(h * 0.2)], duration: animate ? 500 : 0 });
			return;
		}
		map.fitBounds(bounds, { padding, maxZoom: 17.5, duration: animate ? 500 : 0 });
	}
	$effect(() => {
		const d = dest, pl = plan, rd = ready; // 先读取以建立依赖（ready 变化时也要重做：加载完成前搜索的话，范围圈数据此时才能写入）
		destMarker?.remove(); destMarker = undefined;
		if (!map) return;
		map.getContainer().dataset.plan = rd && pl ? String(pl.r) : ''; // 端到端测试读取：范围圈数据已写入
		if (rd) (map.getSource('plan-circle') as maplibregl.GeoJSONSource | undefined)?.setData({ type: 'FeatureCollection', features: pl ? [circlePolygon(pl.c, pl.r)] : [] });
		map.getContainer().dataset.dest = d ? `${d[0].toFixed(5)},${d[1].toFixed(5)}` : '';
		if (!d) { fitted = null; return; }
		destMarker = new maplibregl.Marker({ color: '#1d4ed8' }).setLngLat([d[1], d[0]]).addTo(map);
		// 同一个规划且已经取过景（只是 ready 变化触发的重跑）就不再移动镜头
		if (pl) { if (!fitted || fitted.c !== pl.c || fitted.r !== pl.r) fitPlan(pl); return; }
		const mobile = matchMedia('(max-width: 700px)').matches;
		// 目的地放到抽屉上方的可见区域（手机上抽屉占下半屏）
		map.flyTo({ center: [d[1], d[0]], zoom: 17, offset: [0, mobile ? -Math.round(map.getContainer().clientHeight * 0.2) : 0] });
	});
	// 我的位置：蓝点；跟随模式下地图随位置移动，用户手动拖动地图则退出跟随
	let meMarker: maplibregl.Marker | undefined;
	let centered = false;
	$effect(() => {
		const p = me, fol = follow; // 先读取以建立依赖
		if (!p) { meMarker?.remove(); meMarker = undefined; centered = false; return; }
		if (!map) return;
		if (!meMarker) {
			const dot = document.createElement('div');
			dot.style.cssText = 'width:18px;height:18px;border-radius:50%;background:#2563eb;border:3px solid #fff;box-shadow:0 0 0 6px rgb(37 99 235 / .25)';
			meMarker = new maplibregl.Marker({ element: dot }).setLngLat([p[1], p[0]]).addTo(map);
		} else meMarker.setLngLat([p[1], p[0]]);
		if (fol) { map.easeTo({ center: [p[1], p[0]], zoom: centered ? map.getZoom() : Math.max(map.getZoom(), 16), duration: 600 }); centered = true; }
	});
	$effect(() => { focus; applyFocus(); });
	$effect(() => {
		const sel = selectedId; // 先读取以建立依赖
		if (map && ready) setSelected(map, 'places', sel);
	});
</script>

<div bind:this={el} class="map"></div>

<style>
	.map { position: absolute; inset: 0; }
</style>
