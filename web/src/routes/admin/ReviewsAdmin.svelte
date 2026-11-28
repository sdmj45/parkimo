<script lang="ts">
	import { onMount } from 'svelte';
	import { feature } from '$lib/features';
	type R = { id: number; place_id: string; rating: number; comment: string; name: string; status: string; created_at: string };
	let status = $state('pending');
	let items = $state<R[]>([]);
	let error = $state('');
	async function load() {
		error = '';
		const r = await fetch(`/api/admin/reviews?status=${status}`);
		if (!r.ok) { error = `加载失败（${r.status}）`; items = []; return; }
		items = (await r.json()).items;
	}
	async function set(id: number, to: string) {
		const r = await fetch('/api/admin/reviews', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, status: to }) });
		if (r.ok) items = items.filter((i) => i.id !== id); else error = `更新失败（${r.status}）`;
	}
	onMount(() => { if (feature('reviews')) load(); });
</script>

{#if feature('reviews')}
	<section>
		<h2>评价审核</h2>
		<div class="tabs">{#each ['pending', 'approved', 'rejected'] as s}<button class:on={status === s} onclick={() => { status = s; load(); }}>{{ pending: '待审核', approved: '已通过', rejected: '已拒绝' }[s]}</button>{/each}</div>
		{#if error}<p class="err">{error}</p>{:else if !items.length}<p>没有记录。</p>{/if}
		{#each items as r (r.id)}
			<div class="card">
				<div><strong>{'★'.repeat(r.rating)}</strong> · {r.name} · <a href="/fr/place/{r.place_id}" target="_blank" rel="noopener">{r.place_id}</a> · {r.created_at}</div>
				{#if r.comment}<p>{r.comment}</p>{/if}
				<div class="act">
					{#if r.status !== 'approved'}<button onclick={() => set(r.id, 'approved')}>通过</button>{/if}
					{#if r.status !== 'rejected'}<button onclick={() => set(r.id, 'rejected')}>拒绝</button>{/if}
				</div>
			</div>
		{/each}
	</section>
{/if}

<style>
	section { margin-top: 2rem; border-top: 1px solid #e5e7eb; padding-top: 1rem; }
	.tabs, .act { display: flex; gap: 0.4rem; margin: 0.5rem 0; }
	button { border: 1px solid #d1d5db; background: #fff; border-radius: 999px; padding: 0.25rem 0.8rem; cursor: pointer; font: inherit; }
	button.on { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }
	.card { border: 1px solid #e5e7eb; border-radius: 0.5rem; padding: 0.6rem; margin: 0.6rem 0; } .err { color: #b91c1c; }
</style>
