<script lang="ts">
	import { onMount } from 'svelte';
	import { feature } from '$lib/features';
	type P = { id: string; place_id: string; bytes: number; status: string; name: string; created_at: string };
	let status = $state('pending');
	let items = $state<P[]>([]);
	let error = $state('');
	async function load() {
		error = '';
		const r = await fetch(`/api/admin/photos?status=${status}`);
		if (!r.ok) { error = `加载失败（${r.status}）`; items = []; return; }
		items = (await r.json()).items;
	}
	async function set(id: string, to: string) {
		if (to === 'rejected' && !confirm('拒绝会删除图片文件，无法恢复。继续？')) return;
		const r = await fetch('/api/admin/photos', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, status: to }) });
		if (r.ok) items = items.filter((i) => i.id !== id); else error = `更新失败（${r.status}）`;
	}
	onMount(() => { if (feature('photos')) load(); });
</script>

{#if feature('photos')}
	<section>
		<h2>照片审核</h2>
		<div class="tabs">{#each ['pending', 'approved', 'rejected'] as s}<button class:on={status === s} onclick={() => { status = s; load(); }}>{{ pending: '待审核', approved: '已通过', rejected: '已拒绝' }[s]}</button>{/each}</div>
		{#if error}<p class="err">{error}</p>{:else if !items.length}<p>没有记录。</p>{/if}
		<div class="grid">
			{#each items as p (p.id)}
				<div class="card">
					{#if p.status !== 'rejected'}<img src="/api/admin/photos?file={p.id}" alt="待审核照片" width="200" height="150" />{:else}<div class="gone">已删除</div>{/if}
					<div class="sub">{p.name} · <a href="/fr/place/{p.place_id}" target="_blank" rel="noopener">{p.place_id}</a> · {Math.round(p.bytes / 1024)} KB · {p.created_at}</div>
					<div class="act">
						{#if p.status === 'pending'}<button onclick={() => set(p.id, 'approved')}>通过</button>{/if}
						{#if p.status !== 'rejected'}<button onclick={() => set(p.id, 'rejected')}>拒绝并删除</button>{/if}
					</div>
				</div>
			{/each}
		</div>
	</section>
{/if}

<style>
	section { margin-top: 2rem; border-top: 1px solid #e5e7eb; padding-top: 1rem; }
	.tabs, .act { display: flex; gap: 0.4rem; margin: 0.5rem 0; } .grid { display: flex; flex-wrap: wrap; gap: 0.6rem; }
	button { border: 1px solid #d1d5db; background: #fff; border-radius: 999px; padding: 0.25rem 0.8rem; cursor: pointer; font: inherit; }
	button.on { background: #1d4ed8; color: #fff; border-color: #1d4ed8; }
	.card { border: 1px solid #e5e7eb; border-radius: 0.5rem; padding: 0.6rem; width: 220px; } img { object-fit: cover; border-radius: 0.3rem; }
	.sub { font-size: 0.8rem; color: #4b5563; } .err { color: #b91c1c; } .gone { height: 150px; display: grid; place-items: center; background: #f3f4f6; }
</style>
