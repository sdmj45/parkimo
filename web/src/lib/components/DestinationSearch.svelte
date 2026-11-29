<script lang="ts">
	import { t, type Lang } from '$lib/i18n';
	import { FEE_COLOR, nowStatus, type Place } from '$lib/places';
	import { placesIn } from '$lib/placeTiles';
	import { RADIUS_M, distM, fetchDrive, nearby, suggest, withDrive, type Addr, type Ranked } from '$lib/destination';
	import NavButtons from './NavButtons.svelte';

	let { lang, me = null, onDest, onPlaces, onPick }: { lang: Lang; me?: [number, number] | null; onDest: (d: [number, number] | null) => void; onPlaces: (p: Place[]) => void; onPick: (id: string) => void } = $props();
	let q = $state('');
	let sugg = $state<Addr[]>([]);
	let results = $state<Ranked[] | null>(null);
	let freeOnly = $state(false);
	let openOnly = $state(false);
	let busy = $state(false);
	let seq = 0;
	let timer: ReturnType<typeof setTimeout>;
	let dest: [number, number] | null = null;
	let all: Place[] = [];
	let drive: (number | null)[] | null = null; // 与"距离排序后的候选"同序
	let base: Ranked[] = [];

	function input() {
		clearTimeout(timer);
		const my = ++seq;
		timer = setTimeout(async () => { const r = await suggest(q); if (my === seq) sugg = r; }, 250);
	}
	// 用户位置：没有权限、超时、不支持都当作"没有"，静默
	const position = () => new Promise<[number, number] | null>((res) => {
		if (!('geolocation' in navigator)) return res(null);
		navigator.geolocation.getCurrentPosition((p) => res([p.coords.latitude, p.coords.longitude]), () => res(null), { timeout: 3000, maximumAge: 60000 });
	});

	async function choose(a: Addr) {
		q = a.label; sugg = []; seq++; busy = true; nearMe = false;
		dest = [a.lat, a.lon]; onDest(dest);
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
		lastMe = p; nearMe = true; dest = p;
		const my = ++meSeq, d = RADIUS_M / 111000;
		placesIn([p[1] - d * 1.6, p[0] - d, p[1] + d * 1.6, p[0] + d]).then((l) => { if (my !== meSeq || !nearMe) return; all = l; onPlaces(l); drive = null; recompute(); });
	});
	function recompute() {
		if (!dest) return;
		const first = nearby(dest, all, { freeNow: freeOnly, open: openOnly });
		base = first;
		results = withDrive(first, drive && drive.length === first.length ? drive : null);
	}
	// 筛选条件变化后候选集会变，开车时间不再对应，丢弃后保持距离排序
	function refilter() { drive = null; recompute(); }
	function clear() { nearMe = false; lastMe = null; q = ''; sugg = []; results = null; dest = null; drive = null; seq++; onDest(null); }
</script>

<div class="dest">
	<div class="row">
		<input type="search" bind:value={q} oninput={input} placeholder={t(lang, 'destPlaceholder')} aria-label={t(lang, 'destPlaceholder')} autocomplete="off" />
		{#if q}<button class="x" onclick={clear} aria-label="×">×</button>{/if}
	</div>
	{#if sugg.length}
		<ul class="sugg">{#each sugg as a}<li><button onclick={() => choose(a)}>{a.label}</button></li>{/each}</ul>
	{/if}
	{#if results}
		{#if nearMe}<div class="sub"><strong>{t(lang, 'nearMe')}</strong></div>{/if}
		<div class="opts">
			<label><input type="checkbox" bind:checked={freeOnly} onchange={refilter} /> {t(lang, 'freeNow')}</label>
			<label><input type="checkbox" bind:checked={openOnly} onchange={refilter} /> {t(lang, 'openNow')}</label>
		</div>
		{#if !results.length}<div class="sub">{busy ? '…' : t(lang, 'destNone')}</div>{/if}
		<ul class="res">
			{#each results as r}
				{@const s = nowStatus(r.place)}
				<li>
					<button class="pick" onclick={() => onPick(r.place.id)}>
						<strong>{r.place.name}</strong>
						<span class="badge" style="background:{FEE_COLOR[r.place.fee]}">{t(lang, r.place.fee)}</span>
						<span class="sub">{t(lang, 'walkMin').replace('{n}', String(r.walkMin))} · {Math.round(r.distM / 10) * 10} m{#if r.total != null} · {t(lang, 'totalMin').replace('{n}', String(r.total))}{/if}{#if s === 'closed'} · {t(lang, 'now_closed')}{:else if s === 'free'} · {t(lang, 'now_free')}{/if}</span>
					</button>
					<NavButtons lat={r.place.lat} lon={r.place.lon} {lang} />
				</li>
			{/each}
		</ul>
	{/if}
</div>

<style>
	.dest { background: #fff; border-radius: 0.5rem; padding: 0.5rem; box-shadow: 0 1px 6px rgb(0 0 0 / 0.25); pointer-events: auto; }
	.row { display: flex; gap: 0.3rem; }
	input[type='search'] { flex: 1; font: inherit; padding: 0.35rem 0.6rem; border: 1px solid #d1d5db; border-radius: 0.4rem; min-width: 0; }
	.x { border: 0; background: none; font-size: 1.2rem; cursor: pointer; }
	ul { list-style: none; margin: 0.3rem 0 0; padding: 0; max-height: 32vh; overflow: auto; }
	.sugg button, .pick { display: block; width: 100%; text-align: left; border: 0; background: none; padding: 0.35rem 0.2rem; cursor: pointer; font: inherit; }
	.sugg button:hover, .pick:hover { background: #f3f4f6; }
	.res li { border-top: 1px solid #e5e7eb; padding: 0.2rem 0; }
	.opts { display: flex; gap: 0.8rem; margin-top: 0.3rem; }
	.opts label { font-size: 0.85rem; }
	.badge { color: #fff; border-radius: 0.3rem; padding: 0.05rem 0.4rem; font-size: 0.75rem; margin-left: 0.4rem; }
	.sub { display: block; color: #6b7280; font-size: 0.85rem; }
</style>
