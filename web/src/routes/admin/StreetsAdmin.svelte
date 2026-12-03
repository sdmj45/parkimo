<script lang="ts">
	import { onMount, tick } from 'svelte';
	import AdminMap from './AdminMap.svelte';
	import type { LayerFeature } from '$lib/layers';
	import type { FeatureOverride } from './mapView';
	import { effectiveFee } from './mapView';
	type Commune = { insee: string; name: string; status: string; segments: number; review: number };
	type Seg = { id: number; insee?: string; commune?: string | null; street: string; side: string; from_street: string | null; to_street: string | null; fee: string; zone: string | null; text_fr: string | null; source_url: string | null; status: string; agreement: string; o_fee: string | null; o_parking: string | null; o_source: string | null; o_status: string | null; o_by: string | null; geom: string | null; lat: number | null; lon: number | null };
	type Hint = { label: string; lat: number; lon: number };
	let communes = $state<Commune[]>([]);
	let insee = $state(''), filter = $state(''), q = $state(''), query = $state('');
	let segs = $state<Seg[]>([]);
	let hints = $state<Hint[]>([]);
	let error = $state(''), notice = $state(''), busy = $state(false), title = $state('');
	let last = $state<() => Promise<void>>(async () => {});
	// ---- 街段图层要素（与前台同一套）：点选后改 收费 / 免费 / 待核实 ----
	let ov = $state<Record<string, FeatureOverride>>({});
	let pickedF = $state<LayerFeature | null>(null);
	const pick = (f: LayerFeature) => { pickedF = f; notice = ''; };
	async function loadOverrides() {
		const r = await fetch('/api/admin/features');
		if (r.ok) ov = Object.fromEntries(((await r.json()).items as { fid: string; fee: string | null; status: string }[]).map((o) => [o.fid, { fee: o.fee, status: o.status }]));
	}
	async function setFeature(id: string, body: { fee?: 'paid' | 'free'; status?: 'review'; revert?: true }) {
		const r = await fetch('/api/admin/features', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, ...body }) });
		if (!r.ok) { error = `保存失败（${r.status}）`; return; }
		error = '';
		const next = { ...ov };
		if (body.revert) delete next[id]; else next[id] = body.status === 'review' ? { fee: null, status: 'review' } : { fee: body.fee ?? null, status: 'verified' };
		ov = next;
		notice = '已保存（未发布）：地图已更新，点页面顶部「发布」后前台才会变化';
		window.dispatchEvent(new Event('admin-saved'));
	}
	const feeLabel = { paid: '收费', free: '免费', unknown: '待核实' };
	let urls = $state<Record<number, string>>({});
	let timer: ReturnType<typeof setTimeout> | undefined;

	async function show(url: string, label: string) {
		busy = true; error = ''; title = label;
		try {
			const r = await fetch(url);
			if (!r.ok) throw new Error(String(r.status));
			segs = (await r.json()).items;
			if (!segs.length) notice = '地图已定位到这里，但附近没有可编辑的路段（私有规则库里没有该处的数据）。可试试按街名搜。';
		} catch (e) { error = `加载失败（${(e as Error).message}）`; segs = []; }
		busy = false;
	}
	let locTarget = $state<{ id: string; lat: number; lon: number; n: number } | null>(null);
	let focus = $state<{ lat: number; lon: number; n: number } | null>(null);
	const near = (lat: number, lon: number, label: string) => { focus = { lat, lon, n: (focus?.n ?? 0) + 1 }; last = () => show(`/api/admin/streets?lat=${lat}&lon=${lon}`, label); hints = []; notice = ''; return last(); };
	function locate() {
		if (!navigator.geolocation) { error = '浏览器不支持定位'; return; }
		busy = true; error = '';
		navigator.geolocation.getCurrentPosition((p) => near(p.coords.latitude, p.coords.longitude, '我的位置附近'), () => { busy = false; error = '无法获取定位，请允许浏览器的位置权限'; }, { enableHighAccuracy: true, timeout: 15000 });
	}
	function onInput() {
		clearTimeout(timer);
		const v = query.trim();
		if (v.length < 3) { hints = []; return; }
		timer = setTimeout(async () => {
			try {
				const r = await fetch(`https://api-adresse.data.gouv.fr/search/?q=${encodeURIComponent(v)}&limit=5&autocomplete=1`);
				hints = ((await r.json()).features as { geometry: { coordinates: number[] }; properties: { label: string } }[]).map((f) => ({ label: f.properties.label, lon: f.geometry.coordinates[0], lat: f.geometry.coordinates[1] }));
			} catch { hints = []; }
		}, 250);
	}
	function byName() {
		const v = query.trim();
		if (v.length < 2) return;
		hints = []; notice = '';
		last = () => show(`/api/admin/streets?q=${encodeURIComponent(v)}`, `街名“${v}”`);
		return last();
	}
	async function edit(id: number, patch: Record<string, unknown>) {
		const r = await fetch('/api/admin/streets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, ...patch }) });
		if (r.ok) { error = ''; notice = '已保存（未发布），点页面顶部「发布」后前台才会变化'; window.dispatchEvent(new Event('admin-saved')); await (insee ? loadSegs() : last()); } else error = `保存失败（${r.status}）`;
	}
	async function loadCommunes() {
		const r = await fetch('/api/admin/streets');
		if (r.ok) communes = (await r.json()).items; else error = r.status === 503 ? '未绑定私有规则库（RULES）' : `加载失败（${r.status}）`;
	}
	async function loadSegs() {
		if (!insee) return;
		last = loadSegs;
		await show(`/api/admin/streets?insee=${insee}&status=${filter}&q=${encodeURIComponent(q)}`, '');
	}
	onMount(() => {
		loadCommunes(); loadOverrides();
		const h = (e: Event) => {
			const d = (e as CustomEvent<{ id: string; lat: number; lon: number }>).detail;
			locTarget = { ...d, n: (locTarget?.n ?? 0) + 1 };
			tick().then(() => document.getElementById('streets-admin')?.scrollIntoView({ behavior: 'smooth' }));
		};
		window.addEventListener('admin-locate', h);
		return () => window.removeEventListener('admin-locate', h);
	});
</script>

<section>
	<h2 id="streets-admin">路段管理</h2>
	<div class="row">
		<input class="grow" placeholder="输入地址或街名，如 12 rue de Rivoli Paris" bind:value={query} oninput={onInput} onkeydown={(e) => e.key === 'Enter' && byName()} />
		<button class="main" onclick={byName}>按街名搜</button>
		<button class="main" onclick={locate}>📍 我的位置</button>
	</div>
	{#if hints.length}
		<ul class="hints">{#each hints as h}<li><button onclick={() => { query = h.label; near(h.lat, h.lon, `${h.label} 附近`); }}>{h.label}</button></li>{/each}</ul>
	{/if}
	{#if error}<p class="err">{error}</p>{/if}{#if notice}<p>{notice}</p>{/if}
	{#if busy}<p class="sub">加载中…</p>{/if}
	{#if title}<p class="sub">{title}：{segs.length} 段</p>{/if}

	<AdminMap {focus} locate={locTarget} overrides={ov} selectedId={pickedF?.id ?? null} onpick={pick} onarea={(lat, lon) => near(lat, lon, '地图上点选位置附近')} />

	{#if pickedF}
		{@const cur = effectiveFee(pickedF, ov[pickedF.id])}
		<div class="card sel">
			<div><strong>{pickedF.a ?? '（无街名）'}</strong>{pickedF.s ? ` · ${pickedF.s}` : ''}{pickedF.p ? ` · ${pickedF.p}` : ''}</div>
			<div class="sub">当前：<b class={cur === 'paid' ? 'paid' : cur === 'free' ? 'free' : ''}>{feeLabel[cur]}</b>{ov[pickedF.id] ? ' · 已被后台修改' : ''}{pickedF.e ? ` · 来源：${pickedF.e}` : ''}{pickedF.d ? ` · ${pickedF.d}` : ''}</div>
			{#if pickedF.t}<div class="sub">{pickedF.t}</div>{/if}
			<div class="act">
				<button class="main" disabled={cur === 'paid'} onclick={() => setFeature(pickedF!.id, { fee: 'paid' })}>收费</button>
				<button class="main" disabled={cur === 'free'} onclick={() => setFeature(pickedF!.id, { fee: 'free' })}>免费</button>
				<button disabled={cur === 'unknown'} onclick={() => setFeature(pickedF!.id, { status: 'review' })}>待核实</button>
				<button disabled={!ov[pickedF.id]} onclick={() => setFeature(pickedF!.id, { revert: true })}>撤销</button>
			</div>
		</div>
	{:else}
		<p class="sub">在地图上点一段路边停车（放大到 14 级以上显示），即可标收费 / 免费 / 待核实。</p>
	{/if}

	{#each segs as s (s.id)}
		{@const fee = s.o_fee ?? s.fee}
		<div class="card">
			<div><strong>{s.street}</strong>{s.commune ? ` · ${s.commune}` : ''} · {s.side}{s.from_street ? ` · ${s.from_street} → ${s.to_street ?? ''}` : ''}</div>
			<div class="sub">当前：<b class={fee === 'paid' ? 'paid' : 'free'}>{fee === 'paid' ? '收费' : '免费'}</b> · {s.o_status ?? s.status}{s.o_parking ? ` · 停车位：${s.o_parking}` : ''}{s.o_by ? ` · 已被 ${s.o_by} 修改` : ''}</div>
			{#if s.text_fr}<div class="sub">{s.text_fr}</div>{/if}
			<div class="act">
				<button class="main" disabled={fee === 'paid' && (s.o_status ?? s.status) === 'verified'} onclick={() => edit(s.id, { fee: 'paid', status: 'verified' })}>收费</button>
				<button class="main" disabled={fee === 'free' && (s.o_status ?? s.status) === 'verified'} onclick={() => edit(s.id, { fee: 'free', status: 'verified' })}>免费</button>
				<button onclick={() => edit(s.id, { revert: true })}>撤销</button>
			</div>
			<details>
				<summary>更多</summary>
				<div class="act">
					<button onclick={() => edit(s.id, { status: 'review' })}>标待核实（隐藏）</button>
					<button onclick={() => edit(s.id, { parking: 'no' })}>无停车位（隐藏）</button>
					<button onclick={() => edit(s.id, { parking: 'yes' })}>有停车位</button>
				</div>
				<div class="act"><input placeholder="来源链接 https://…" bind:value={urls[s.id]} /><button onclick={() => edit(s.id, { source_url: urls[s.id] })}>保存来源</button>{#if s.o_source ?? s.source_url}<a href={s.o_source ?? s.source_url} target="_blank" rel="noopener noreferrer">来源</a>{/if}</div>
			</details>
		</div>
	{/each}

	<details class="browse">
		<summary>按市镇浏览</summary>
		<div class="row">
			<select bind:value={insee} onchange={loadSegs}>
				<option value="">选择市镇…</option>
				{#each communes as c}<option value={c.insee}>{c.name}（{c.segments} 段{c.review ? `，待核实 ${c.review}` : ''}）</option>{/each}
			</select>
			<select bind:value={filter} onchange={loadSegs}><option value="">全部</option><option value="review">待核实</option><option value="verified">已核对</option></select>
			<input placeholder="街名" bind:value={q} onchange={loadSegs} />
		</div>
	</details>
</section>

<style>
	section { margin-top: 2rem; } .row, .act { display: flex; gap: 0.4rem; flex-wrap: wrap; margin: 0.5rem 0; } .grow { flex: 1 1 14rem; min-width: 0; }
	input { padding: 0.4rem 0.6rem; border: 1px solid #d1d5db; border-radius: 0.5rem; font: inherit; }
	button { border: 1px solid #d1d5db; background: #fff; border-radius: 999px; padding: 0.25rem 0.8rem; cursor: pointer; font: inherit; }
	button.main { padding: 0.5rem 1.2rem; font-weight: 600; } button:disabled { opacity: 0.45; cursor: default; }
	.hints { list-style: none; padding: 0; margin: 0; border: 1px solid #e5e7eb; border-radius: 0.5rem; } .hints button { width: 100%; text-align: left; border: 0; border-radius: 0; background: none; }
	.card { border: 1px solid #e5e7eb; border-radius: 0.5rem; padding: 0.6rem; margin: 0.6rem 0; } .sub { color: #6b7280; font-size: 0.85rem; } .err { color: #b91c1c; }
	.card.sel { border-color: #1d4ed8; box-shadow: 0 0 0 2px #bfdbfe; }
	.paid { color: #b45309; } .free { color: #15803d; } .browse { margin-top: 1.5rem; }
</style>
