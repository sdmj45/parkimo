<script lang="ts">
	import { t, type Lang } from '$lib/i18n';
	import { FEE_COLOR, nowStatus, type Place } from '$lib/places';
	import { placesIn } from '$lib/placeTiles';
	import { RADIUS_M, distM, fetchDrive, nearby, withDrive, nearbyStreets, nearestStreetName, groupNearby, type Mixed, streetGeometry, type Ranked, type StreetFeat, type StreetHit } from '$lib/destination';
	import { cellsFor, loadCell } from '$lib/layers';
	import { suggestAll, addRecent, loadRecent, removeRecent, clearRecent, type Hit } from '$lib/search';
	import { navUrl, defaultApp, type NavApp } from '$lib/nav';
	import { placeTitle } from '$lib/placeName';
	import { placePoints } from '$lib/fee';
	import type { TripSpot } from '$lib/local';
	import { onMount } from 'svelte';
	let app = $state<NavApp>('google');
	onMount(() => (app = defaultApp()));

	let { radius = $bindable(500), onSpot, lang, me = null, showList = true, freeNow = false, openNow = false, known = [], streetOn = false, onStreet, onopen, onDest, onPlaces, onPick, children }: { radius?: number; onSpot?: (s: TripSpot) => void; streetOn?: boolean; onStreet?: (f: StreetFeat, geom: ReturnType<typeof streetGeometry>) => void; known?: Place[]; children?: import('svelte').Snippet; freeNow?: boolean; openNow?: boolean; lang: Lang; me?: [number, number] | null; showList?: boolean; onopen?: () => void; onDest: (d: [number, number] | null) => void; onPlaces: (p: Place[]) => void; onPick: (id: string) => void } = $props();
	let q = $state('');
	let sugg = $state<Hit[]>([]);
	let recent = $state<Hit[]>([]);
	let focused = $state(false);
	let results = $state<Ranked[] | null>(null);
	let busy = $state(false);
	let seq = 0;
	let timer: ReturnType<typeof setTimeout>;
	let dest: [number, number] | null = null;
	let all: Place[] = [];
	let drive: (number | null)[] | null = null; // 与"距离排序后的候选"同序
	let base: Ranked[] = [];
	let streetAll = $state<StreetFeat[]>([]);
	let streetRes = $state<StreetHit[]>([]);
	let streetOnly = $state(false);
	let shown = $state<Record<string, boolean>>({}); // 各组是否展开全部
	const PER_GROUP = 8;
	let stSeq = 0;
	// 加载目的地周围的路边路段分块（列表里的路边项，以及给无名停车场补街道名）
	async function loadStreets(c: [number, number]) {
		const my = ++stSeq, d = RADIUS_M / 111000;
		const keys = await cellsFor('street', [c[1] - d * 1.6, c[0] - d, c[1] + d * 1.6, c[0] + d]);
		const lists = await Promise.all(keys.map((k) => loadCell('street', k)));
		if (my !== stSeq) return;
		streetAll = lists.flat() as unknown as StreetFeat[];
		recompute();
	}
	// 合并后的列表：停车场 + 路边路段，已核实按距离在前，待核实在后
	const groups = $derived(results ? groupNearby(streetOnly ? [] : results, streetRes, radius) : { free: [], paid: [], unsure: [] });
	const GROUPS = [['free', 'groupFree'], ['paid', 'groupPaid'], ['unsure', 'groupUnsure']] as const;
	const total = $derived(groups.free.length + groups.paid.length + groups.unsure.length);
	function spotOf(m: Mixed): TripSpot {
		return m.kind === 'place'
			? { id: m.id, name: titleOf(m.r!.place), lat: m.r!.place.lat, lon: m.r!.place.lon, fee: m.fee, kind: 'place' }
			: { id: m.id, name: `${t(lang, 'streetShort')} · ${m.h!.f.a ?? t(lang, 'noData')}`, lat: m.h!.f.y, lon: m.h!.f.x, fee: m.fee, kind: 'street' };
	}
	const priceOf = (p: Place): string => p.rateNote || placePoints(p).map((x) => `${x.hours} h ${x.price} €`).slice(0, 2).join(' · ');
	const timeOf = (m: Mixed): string => m.kind === 'place' ? (m.r!.place.hours ?? '') : String((lang === 'zh' ? m.h!.f.tz : lang === 'en' ? m.h!.f.te : m.h!.f.t) ?? m.h!.f.t ?? '');
	const titleOf = (p: Place) => placeTitle(p, lang, nearestStreetName([p.lat, p.lon], streetAll));

	let inputEl: HTMLInputElement | undefined;
	// 回车/键盘搜索键：等建议出来后自动选第一条，并收起键盘
	async function submit(e: Event) {
		e.preventDefault();
		if (q.trim().length < 3) return;
		clearTimeout(timer);
		const my = ++seq;
		const r = await suggestAll(q, me ?? [48.8566, 2.3522], known, (p) => placeTitle(p, lang));
		if (my !== seq) return;
		inputEl?.blur();
		if (r.length) choose(r[0]); else sugg = [];
	}
	function input() {
		clearTimeout(timer);
		const my = ++seq;
		timer = setTimeout(async () => { const r = q.trim().length < 3 ? [] : await suggestAll(q, me ?? [48.8566, 2.3522], known, (p) => placeTitle(p, lang)); if (my === seq) sugg = r; }, 250);
	}
	// 用户位置：没有权限、超时、不支持都当作"没有"，静默
	const position = () => new Promise<[number, number] | null>((res) => {
		if (!('geolocation' in navigator)) return res(null);
		navigator.geolocation.getCurrentPosition((p) => res([p.coords.latitude, p.coords.longitude]), () => res(null), { timeout: 3000, maximumAge: 60000 });
	});

	async function choose(a: Hit) {
		inputEl?.blur();
		recent = addRecent(a);
		q = a.label; sugg = []; seq++; busy = true; nearMe = false; onopen?.();
		dest = [a.lat, a.lon]; onDest(dest); loadStreets(dest);
		const d = RADIUS_M / 111000;
		all = await placesIn([a.lon - d * 1.6, a.lat - d, a.lon + d * 1.6, a.lat + d]);
		onPlaces(all);
		const my = seq;
		recompute(); busy = false; // 先立即给出按距离排序的结果
		const origin = await position();
		if (!origin || my !== seq || !base.length) return;
		const m = await fetchDrive(origin, base); // 失败/额度用完 → null，什么都不变
		if (my !== seq || !m) return;
		drive = m; recompute();
	}
	// 实时定位：以我的位置为中心列出附近停车场（移动超过 150 m 才刷新，避免抖动）
	let nearMe = $state(false);
	let lastMe: [number, number] | null = null;
	let meSeq = 0;
	$effect(() => {
		const p = me;
		if (!p) { if (nearMe) { nearMe = false; dest = null; results = null; all = []; lastMe = null; } return; }
		if (q && !nearMe) return; // 用户正在查目的地，不打断
		if (lastMe && distM(lastMe, p) < 150) return;
		lastMe = p; nearMe = true; dest = p; loadStreets(p);
		const my = ++meSeq, d = RADIUS_M / 111000;
		placesIn([p[1] - d * 1.6, p[0] - d, p[1] + d * 1.6, p[0] + d]).then((l) => { if (my !== meSeq || !nearMe) return; all = l; onPlaces(l); drive = null; recompute(); });
	});
	function recompute() {
		if (!dest) return;
		streetRes = nearbyStreets(dest, streetAll, { freeOnly: freeNow, limit: 400, radius });
		const first = nearby(dest, all, { freeNow, open: openNow, radius }, new Date(), 150);
		base = first;
		results = withDrive(first, drive && drive.length === first.length ? drive : null);
	}
	// 筛选条件变化后候选集会变，开车时间不再对应，丢弃后保持距离排序
	$effect(() => { freeNow; openNow; streetOn; radius; refilter(); });
	function refilter() { drive = null; recompute(); }
	function clear() { streetAll = []; streetRes = []; nearMe = false; lastMe = null; q = ''; sugg = []; results = null; dest = null; drive = null; seq++; onDest(null); }
</script>

<div class="dest">
	<form class="row" onsubmit={submit}>
		<input bind:this={inputEl} type="search" enterkeyhint="search" bind:value={q} oninput={input} onfocus={() => { recent = loadRecent(); focused = true; onopen?.(); }} onblur={() => setTimeout(() => (focused = false), 150)} placeholder={t(lang, 'destPlaceholder')} aria-label={t(lang, 'destPlaceholder')} autocomplete="off" />
		{#if q}<button type="button" class="x" onclick={clear} aria-label="×">×</button>{/if}
	</form>
	{#if sugg.length}
		<ul class="sugg">{#each sugg as a}<li><button onclick={() => choose(a)}><span class="ic" aria-hidden="true">{a.icon}</span>{a.label}</button></li>{/each}</ul>
	{:else if focused && !q && recent.length}
		<div class="sub rh"><strong>{t(lang, 'recent')}</strong><button class="lnk" onmousedown={(e) => e.preventDefault()} onclick={() => (recent = clearRecent())}>{t(lang, 'clearAll')}</button></div>
		<ul class="sugg">{#each recent as a (a.label)}<li class="rec"><button onmousedown={(e) => e.preventDefault()} onclick={() => choose(a)}><span class="ic" aria-hidden="true">🕘</span>{a.label}</button><button class="del" onmousedown={(e) => e.preventDefault()} onclick={() => (recent = removeRecent(a.label))} aria-label={t(lang, 'removeItem')}>×</button></li>{/each}</ul>
	{/if}
	{#if showList}{@render children?.()}{/if}
	{#if results && showList}
		{#if nearMe}<div class="sub"><strong>{t(lang, 'nearMe')}</strong></div>{/if}
		<div class="seg" role="group" aria-label={t(lang, 'radiusLbl')}><span class="sub">{t(lang, 'radiusLbl')}</span>{#each [300, 500, 1000] as r}<button class:on={radius === r} onclick={() => (radius = r)}>{r === 1000 ? '1 km' : r + ' m'}</button>{/each}</div>
		<label class="only"><input type="checkbox" bind:checked={streetOnly} /> {t(lang, 'streetOnly')}</label>
		{#if !total}<div class="sub">{busy ? '…' : t(lang, 'planNone')}</div>{/if}
		{#each GROUPS as [g, label]}
			{#if groups[g].length}
				<h3 class="gh gh-{g}">{t(lang, label)} <span>({groups[g].length})</span></h3>
				<ul class="res">
					{#each shown[g] ? groups[g] : groups[g].slice(0, PER_GROUP) as m (m.id)}
						{@const price = m.kind === 'place' ? priceOf(m.r!.place) : ''}
						{@const time = timeOf(m)}
						<li>
							{#if m.kind === 'street'}
								{@const h = m.h!}
								<button class="pick" onclick={() => onStreet?.(h.f, streetGeometry(h.f))}>
									<strong>{t(lang, 'streetShort')} · {h.f.a ?? t(lang, 'noData')}</strong>
									<span class="badge" style="background:{FEE_COLOR[m.fee]}">{h.f.i || !m.verified ? t(lang, 'inferBadge') : h.f.pt ? t(lang, 'paidPartialShort') : t(lang, m.fee)}</span>
									<span class="sub">{t(lang, 'walkMin').replace('{n}', String(m.walkMin))} · {Math.round(m.distM / 10) * 10} m{#if time} · {time}{/if}</span>
								</button>
							{:else}
								{@const r = m.r!}
								{@const s = nowStatus(r.place)}
								<button class="pick" onclick={() => onPick(r.place.id)}>
									<strong>{titleOf(r.place)}</strong>
									<span class="badge" style="background:{FEE_COLOR[r.place.fee]}">{t(lang, r.place.fee)}</span>
									<span class="sub">{t(lang, 'walkMin').replace('{n}', String(r.walkMin))} · {Math.round(r.distM / 10) * 10} m{#if price} · {price}{/if}{#if time} · {time}{/if}{#if r.total != null} · {t(lang, 'totalMin').replace('{n}', String(r.total))}{/if}{#if s === 'closed'} · {t(lang, 'now_closed')}{:else if s === 'free'} · {t(lang, 'now_free')}{/if}</span>
								</button>
							{/if}
							<button class="spot" onclick={() => onSpot?.(spotOf(m))}>{t(lang, 'pickHere')}</button>
							{#if m.kind === 'place'}<a class="navi" href={navUrl(app, m.r!.place.lat, m.r!.place.lon)} target="_blank" rel="noopener noreferrer" aria-label={t(lang, 'navigate')}>➤</a>{/if}
						</li>
					{/each}
				</ul>
				{#if groups[g].length > PER_GROUP && !shown[g]}<button class="more" onclick={() => (shown = { ...shown, [g]: true })}>{t(lang, 'showMore')} ({groups[g].length - PER_GROUP})</button>{/if}
			{/if}
		{/each}
	{/if}
</div>

<style>
	.seg { display: flex; gap: 0.3rem; margin-top: 0.3rem; align-items: center; }
	.gh { font-size: 0.9rem; margin: 0.6rem 0 0; display: flex; gap: 0.3rem; }
	.gh span { color: #6b7280; font-weight: normal; }
	.gh-free { color: #15803d; } .gh-paid { color: #c2410c; } .gh-unsure { color: #4b5563; }
	.spot { flex: none; border: 1px solid #1d4ed8; color: #1d4ed8; background: #fff; border-radius: 999px; padding: 0.2rem 0.6rem; font-size: 0.8rem; cursor: pointer; }
	.more { margin: 0.3rem 0; }
	.seg button { flex: none; border: 1px solid #d1d5db; background: #fff; border-radius: 999px; padding: 0.25rem; cursor: pointer; font: inherit; font-size: 0.85rem; }
	.seg button.on { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }
	.only { display: block; font-size: 0.85rem; padding: 0.2rem 0.1rem; }
	.ic { display: inline-block; width: 1.5rem; }
	.rh { display: flex; justify-content: space-between; align-items: center; margin-top: 0.3rem; }
	.lnk { border: 0; background: none; color: #1d4ed8; cursor: pointer; font: inherit; font-size: 0.85rem; }
	.rec { display: flex; }
	.rec .del { width: 2.2rem; border: 0; background: none; font-size: 1.2rem; cursor: pointer; color: #6b7280; }
	.dest { padding: 0.5rem 0.6rem; }
	.row { display: flex; gap: 0.3rem; }
	input[type='search'] { flex: 1; font: inherit; padding: 0.35rem 0.6rem; border: 1px solid #d1d5db; border-radius: 0.4rem; min-width: 0; }
	.x { border: 0; background: none; font-size: 1.2rem; cursor: pointer; }
	ul { list-style: none; margin: 0.3rem 0 0; padding: 0; max-height: 38vh; overflow: auto; }
	.sugg button, .pick { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 0.35rem 0.2rem; cursor: pointer; font: inherit; }
	.sugg button:hover, .pick:hover { background: #f3f4f6; }
	.res li { border-top: 1px solid #e5e7eb; padding: 0.1rem 0; display: flex; align-items: center; gap: 0.3rem; }
	.res .pick { flex: 1; min-width: 0; }
	.navi { flex: none; width: 2.4rem; height: 2.4rem; border-radius: 50%; background: #1d4ed8; color: #fff; display: inline-flex; align-items: center; justify-content: center; text-decoration: none; font-size: 1.1rem; }
	.badge { color: #fff; border-radius: 0.3rem; padding: 0.05rem 0.4rem; font-size: 0.75rem; margin-left: 0.4rem; }
	.sub { display: block; color: #6b7280; font-size: 0.85rem; }
</style>
