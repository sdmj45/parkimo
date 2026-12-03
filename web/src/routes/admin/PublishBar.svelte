<script lang="ts">
	import { onMount } from 'svelte';
	let pending = $state(0), last = $state<string | null>(null), configured = $state(true);
	let busy = $state(false), msg = $state(''), err = $state('');

	async function load() {
		try {
			const r = await fetch('/api/admin/publish');
			if (!r.ok) return;
			const j = await r.json();
			pending = j.pending; last = j.last_published; configured = j.configured;
		} catch { /* 忽略 */ }
	}
	async function publish() {
		busy = true; err = ''; msg = '';
		try {
			const r = await fetch('/api/admin/publish', { method: 'POST' });
			if (r.ok) msg = '已触发发布，约几分钟后前台生效';
			else err = r.status === 503 ? '未配置发布令牌（DISPATCH_TOKEN / DISPATCH_REPO），见 docs/deploy.md' : `发布失败（${r.status}）`;
		} catch { err = '发布失败（网络错误）'; }
		busy = false;
		await load();
	}
	onMount(() => {
		load();
		const t = setInterval(load, 8000);
		window.addEventListener('admin-saved', load);
		return () => { clearInterval(t); window.removeEventListener('admin-saved', load); };
	});
</script>

<div class="bar" class:dirty={pending > 0}>
	<span>{pending > 0 ? `有 ${pending} 条修改未发布（前台暂未变化）` : '没有未发布的修改'}{last ? ` · 上次发布 ${last} UTC` : ''}</span>
	<button class="pub" disabled={busy || pending === 0} onclick={publish}>{busy ? '发布中…' : '发布'}</button>
	{#if msg}<span class="ok">{msg}</span>{/if}{#if err}<span class="err">{err}</span>{/if}{#if !configured}<span class="err">发布令牌未配置</span>{/if}
</div>

<style>
	.bar { position: sticky; top: 0; z-index: 20; display: flex; gap: 0.6rem; align-items: center; flex-wrap: wrap; padding: 0.5rem 0.8rem; margin: 0 0 1rem; background: #f3f4f6; border: 1px solid #e5e7eb; border-radius: 0.5rem; font-size: 0.9rem; }
	.bar.dirty { background: #fffbeb; border-color: #f59e0b; }
	.pub { background: #1d4ed8; color: #fff; border: 0; border-radius: 999px; padding: 0.4rem 1.2rem; font: inherit; font-weight: 700; cursor: pointer; } .pub:disabled { opacity: 0.45; cursor: default; }
	.ok { color: #15803d; } .err { color: #b91c1c; }
</style>
