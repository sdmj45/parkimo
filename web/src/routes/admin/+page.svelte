<script lang="ts">
	import { onMount } from 'svelte';
	import ReviewsAdmin from './ReviewsAdmin.svelte';
	import PhotosAdmin from './PhotosAdmin.svelte';
	import StreetsAdmin from './StreetsAdmin.svelte';
	import PlacesAdmin from './PlacesAdmin.svelte';
	import PublishBar from './PublishBar.svelte';
	type Item = { id: number; place_id: string; kind: string; message: string; contact: string | null; lang: string | null; status: string; created_at: string; lat: number | null; lon: number | null; field: string | null; value: string | null; auto: number };
	let status = $state('new');
	let items = $state<Item[]>([]);
	let error = $state('');
	let loading = $state(false);

	async function load() {
		loading = true; error = '';
		try {
			const r = await fetch(`/api/admin/feedback?status=${status}`);
			if (r.status === 401 || r.status === 403) { if (r.status === 401) location.href = '/api/admin/login'; throw new Error(String(r.status)); }
			if (!r.ok) throw new Error(String(r.status));
			items = (await r.json()).items;
		} catch (e) {
			error = `加载失败（${(e as Error).message}）。需用 GitHub 登录且账号在管理员名单内（/api/admin/login）。`;
			items = [];
		}
		loading = false;
	}
	let patches = $state<Record<number, string>>({});
	let notice = $state('');
	async function set(id: number, to: string) {
		let patch: unknown;
		if (to === 'accepted' && patches[id]?.trim()) {
			try { patch = JSON.parse(patches[id]); } catch { error = '补丁不是合法 JSON'; return; }
		}
		const r = await fetch('/api/admin/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, status: to, patch }) });
		if (r.ok) {
			const j = await r.json();
			notice = j.applied === 'street' ? '已采纳并写入路段修改（未发布），点页面顶部「发布」后前台才会变化' : j.github === 'sent' ? '已通知 GitHub，稍后会出现一个草稿 PR' : j.github === 'not_configured' ? '已采纳（未配置 GitHub，不会自动开 PR）' : '';
			items = items.filter((i) => i.id !== id);
		} else error = `更新失败（${r.status}）`;
	}
	onMount(load);
</script>

<svelte:head><title>Admin</title><meta name="robots" content="noindex,nofollow" /></svelte:head>

<article>
	<PublishBar />
	<h1>纠错反馈审核</h1>
	<div class="tabs">
		{#each ['new', 'accepted', 'rejected'] as s}
			<button class:on={status === s} onclick={() => { status = s; load(); }}>{{ new: '待处理', accepted: '已采纳', rejected: '已拒绝' }[s]}</button>
		{/each}
	</div>
	{#if error}<p class="err">{error}</p>{/if}
	{#if notice}<p>{notice}</p>{/if}
	{#if loading}<p>加载中…</p>{:else if !items.length && !error}<p>没有记录。</p>{/if}
	{#each items as i (i.id)}
		<div class="card">
			<div><strong>{i.kind}</strong> · <a href="/fr/place/{i.place_id}" target="_blank" rel="noopener">{i.place_id}</a> · {i.created_at} · {i.lang ?? '-'}</div>
			{#if i.field}<div class="sub">建议：{i.field} = <strong>{i.value}</strong>{#if i.auto} · 已自动采纳{/if}</div>{/if}
			<p class="msg">{i.message}</p>
			{#if /^(st|pst|zn|in|pl)-/.test(i.place_id) && i.lat != null && i.lon != null}<button class="loc" onclick={() => window.dispatchEvent(new CustomEvent('admin-locate', { detail: { id: i.place_id, lat: i.lat, lon: i.lon } }))}>📍 在地图上定位该路段</button>{/if}
			{#if i.contact}<div class="sub">联系：{i.contact}</div>{/if}
			<div class="act">
				{#if i.status === 'new'}<textarea rows="2" placeholder={'可选补丁，如 {"hours":"07h / 23h"}；字段：hours fee rateNote spaces address freeRule notes operator add_source'} bind:value={patches[i.id]}></textarea>{/if}
				{#if i.status !== 'accepted'}<button onclick={() => set(i.id, 'accepted')}>采纳</button>{/if}
				{#if i.status !== 'rejected'}<button onclick={() => set(i.id, 'rejected')}>拒绝</button>{/if}
				{#if i.status !== 'new'}<button onclick={() => set(i.id, 'new')}>退回待处理</button>{/if}
			</div>
		</div>
	{/each}
	<PlacesAdmin />
	<StreetsAdmin />
	<ReviewsAdmin />
	<PhotosAdmin />
</article>

<style>
	article { max-width: 44rem; margin: 0 auto; padding: 1rem; overflow: auto; height: 100%; box-sizing: border-box; }
	.tabs, .act { display: flex; gap: 0.4rem; margin: 0.5rem 0; }
	button { border: 1px solid #d1d5db; background: #fff; border-radius: 999px; padding: 0.25rem 0.8rem; cursor: pointer; font: inherit; }
	button.on { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }
	.card { border: 1px solid #e5e7eb; border-radius: 0.5rem; padding: 0.6rem; margin: 0.6rem 0; }
	.msg { white-space: pre-wrap; margin: 0.4rem 0; } .sub { color: #6b7280; font-size: 0.85rem; } .err { color: #b91c1c; }
</style>
