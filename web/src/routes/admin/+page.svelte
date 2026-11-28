<script lang="ts">
	import { onMount } from 'svelte';
	type Item = { id: number; place_id: string; kind: string; message: string; contact: string | null; lang: string | null; status: string; created_at: string };
	let status = $state('new');
	let items = $state<Item[]>([]);
	let error = $state('');
	let loading = $state(false);

	async function load() {
		loading = true; error = '';
		try {
			const r = await fetch(`/api/admin/feedback?status=${status}`);
			if (!r.ok) throw new Error(String(r.status));
			items = (await r.json()).items;
		} catch (e) {
			error = `加载失败（${(e as Error).message}）。需通过 Cloudflare Access 登录且邮箱在管理员名单内。`;
			items = [];
		}
		loading = false;
	}
	async function set(id: number, to: string) {
		const r = await fetch('/api/admin/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, status: to }) });
		if (r.ok) items = items.filter((i) => i.id !== id);
		else error = `更新失败（${r.status}）`;
	}
	onMount(load);
</script>

<svelte:head><title>Admin</title><meta name="robots" content="noindex,nofollow" /></svelte:head>

<article>
	<h1>纠错反馈审核</h1>
	<div class="tabs">
		{#each ['new', 'accepted', 'rejected'] as s}
			<button class:on={status === s} onclick={() => { status = s; load(); }}>{{ new: '待处理', accepted: '已采纳', rejected: '已拒绝' }[s]}</button>
		{/each}
	</div>
	{#if error}<p class="err">{error}</p>{/if}
	{#if loading}<p>加载中…</p>{:else if !items.length && !error}<p>没有记录。</p>{/if}
	{#each items as i (i.id)}
		<div class="card">
			<div><strong>{i.kind}</strong> · <a href="/fr/place/{i.place_id}" target="_blank" rel="noopener">{i.place_id}</a> · {i.created_at} · {i.lang ?? '-'}</div>
			<p class="msg">{i.message}</p>
			{#if i.contact}<div class="sub">联系：{i.contact}</div>{/if}
			<div class="act">
				{#if i.status !== 'accepted'}<button onclick={() => set(i.id, 'accepted')}>采纳</button>{/if}
				{#if i.status !== 'rejected'}<button onclick={() => set(i.id, 'rejected')}>拒绝</button>{/if}
				{#if i.status !== 'new'}<button onclick={() => set(i.id, 'new')}>退回待处理</button>{/if}
			</div>
		</div>
	{/each}
</article>

<style>
	article { max-width: 44rem; margin: 0 auto; padding: 1rem; overflow: auto; height: 100%; box-sizing: border-box; }
	.tabs, .act { display: flex; gap: 0.4rem; margin: 0.5rem 0; }
	button { border: 1px solid #d1d5db; background: #fff; border-radius: 999px; padding: 0.25rem 0.8rem; cursor: pointer; font: inherit; }
	button.on { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }
	.card { border: 1px solid #e5e7eb; border-radius: 0.5rem; padding: 0.6rem; margin: 0.6rem 0; }
	.msg { white-space: pre-wrap; margin: 0.4rem 0; } .sub { color: #6b7280; font-size: 0.85rem; } .err { color: #b91c1c; }
</style>
