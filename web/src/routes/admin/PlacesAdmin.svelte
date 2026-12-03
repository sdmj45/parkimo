<script lang="ts">
	import { onMount } from 'svelte';
	type Item = { place_id: string; field: string; value: string; source: string; updated_at: string };
	let items = $state<Item[]>([]);
	let error = $state('');
	let pid = $state(''), field = $state('fee'), value = $state('free');
	async function load() {
		const r = await fetch('/api/admin/places');
		if (r.ok) items = (await r.json()).items; else error = `加载失败（${r.status}）`;
	}
	async function post(body: unknown) {
		const r = await fetch('/api/admin/places', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
		if (!r.ok) error = `操作失败（${r.status}）`; else { error = ''; window.dispatchEvent(new Event('admin-saved')); await load(); }
	}
	onMount(load);
</script>

<section>
	<h2>停车场覆盖（自动采纳 / 手工设置）</h2>
	{#if error}<p class="err">{error}</p>{/if}
	<div class="row">
		<input placeholder="place id" bind:value={pid} />
		<select bind:value={field}><option>fee</option><option>spaces</option></select>
		{#if field === 'fee'}<select bind:value={value}><option>free</option><option>conditional</option><option>paid</option><option>unknown</option></select>{:else}<input type="number" min="0" bind:value={value} />{/if}
		<button onclick={() => post({ place_id: pid, field, value })}>设置</button>
	</div>
	{#each items as i (i.place_id + i.field)}
		<div class="card"><a href="/fr/place/{i.place_id}" target="_blank" rel="noopener">{i.place_id}</a> · {i.field} = <strong>{i.value}</strong> · {i.source === 'auto' ? '自动采纳' : i.source} · {i.updated_at}
			<button onclick={() => post({ place_id: i.place_id, field: i.field, revert: true })}>撤销</button></div>
	{:else}<p>暂无覆盖。</p>{/each}
</section>

<style>
	section { margin-top: 2rem; } .row { display: flex; gap: 0.4rem; flex-wrap: wrap; margin: 0.5rem 0; }
	button { border: 1px solid #d1d5db; background: #fff; border-radius: 999px; padding: 0.25rem 0.8rem; cursor: pointer; font: inherit; }
	.card { border: 1px solid #e5e7eb; border-radius: 0.5rem; padding: 0.5rem; margin: 0.4rem 0; } .err { color: #b91c1c; }
</style>
