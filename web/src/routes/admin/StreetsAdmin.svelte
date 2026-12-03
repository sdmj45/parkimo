<script lang="ts">
	import { onMount } from 'svelte';
	type Commune = { insee: string; name: string; status: string; segments: number; review: number };
	type Seg = { id: number; street: string; side: string; from_street: string | null; to_street: string | null; fee: string; zone: string | null; text_fr: string | null; source_url: string | null; status: string; agreement: string; o_fee: string | null; o_parking: string | null; o_source: string | null; o_status: string | null; o_by: string | null };
	let communes = $state<Commune[]>([]);
	let insee = $state(''), filter = $state(''), q = $state('');
	let segs = $state<Seg[]>([]);
	let error = $state(''), notice = $state('');
	async function loadCommunes() {
		const r = await fetch('/api/admin/streets');
		if (r.ok) communes = (await r.json()).items; else error = r.status === 503 ? '未绑定私有规则库（RULES）' : `加载失败（${r.status}）`;
	}
	async function loadSegs() {
		if (!insee) return;
		const r = await fetch(`/api/admin/streets?insee=${insee}&status=${filter}&q=${encodeURIComponent(q)}`);
		if (r.ok) segs = (await r.json()).items; else error = `加载失败（${r.status}）`;
	}
	async function edit(id: number, patch: Record<string, unknown>) {
		const r = await fetch('/api/admin/streets', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, ...patch }) });
		if (r.ok) { error = ''; notice = '已保存，部署后生效（已自动触发）'; await loadSegs(); } else error = `保存失败（${r.status}）`;
	}
	let urls = $state<Record<number, string>>({});
	onMount(loadCommunes);
</script>

<section>
	<h2>路段管理（收费 / 免费 / 待核实 / 有无停车位）</h2>
	{#if error}<p class="err">{error}</p>{/if}{#if notice}<p>{notice}</p>{/if}
	<div class="row">
		<select bind:value={insee} onchange={loadSegs}>
			<option value="">选择市镇…</option>
			{#each communes as c}<option value={c.insee}>{c.name}（{c.segments} 段{c.review ? `，待核实 ${c.review}` : ''}）</option>{/each}
		</select>
		<select bind:value={filter} onchange={loadSegs}><option value="">全部</option><option value="review">待核实</option><option value="verified">已核对</option></select>
		<input placeholder="街名" bind:value={q} onchange={loadSegs} />
	</div>
	{#each segs as s (s.id)}
		<div class="card">
			<div><strong>{s.street}</strong> · {s.side}{s.from_street ? ` · ${s.from_street} → ${s.to_street ?? ''}` : ''}</div>
			<div class="sub">当前：{s.o_fee ?? s.fee} · {s.o_status ?? s.status} · 停车位：{s.o_parking ?? '未改'}{s.o_by ? ` · 已被 ${s.o_by} 修改` : ''}</div>
			{#if s.text_fr}<div class="sub">{s.text_fr}</div>{/if}
			{#if s.o_source ?? s.source_url}<a href={s.o_source ?? s.source_url} target="_blank" rel="noopener noreferrer">来源</a>{/if}
			<div class="act">
				<button onclick={() => edit(s.id, { fee: 'paid', status: 'verified' })}>确认收费</button>
				<button onclick={() => edit(s.id, { fee: 'free', status: 'verified' })}>确认免费</button>
				<button onclick={() => edit(s.id, { status: 'review' })}>标待核实（隐藏）</button>
				<button onclick={() => edit(s.id, { parking: 'no' })}>无停车位（隐藏）</button>
				<button onclick={() => edit(s.id, { parking: 'yes' })}>有停车位</button>
				<button onclick={() => edit(s.id, { revert: true })}>撤销修改</button>
			</div>
			<div class="act"><input placeholder="来源链接 https://…" bind:value={urls[s.id]} /><button onclick={() => edit(s.id, { source_url: urls[s.id] })}>保存来源</button></div>
		</div>
	{/each}
</section>

<style>
	section { margin-top: 2rem; } .row, .act { display: flex; gap: 0.4rem; flex-wrap: wrap; margin: 0.5rem 0; }
	button { border: 1px solid #d1d5db; background: #fff; border-radius: 999px; padding: 0.25rem 0.8rem; cursor: pointer; font: inherit; }
	.card { border: 1px solid #e5e7eb; border-radius: 0.5rem; padding: 0.6rem; margin: 0.6rem 0; } .sub { color: #6b7280; font-size: 0.85rem; } .err { color: #b91c1c; }
</style>
