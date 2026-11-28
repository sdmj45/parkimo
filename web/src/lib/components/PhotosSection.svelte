<script lang="ts">
	import { onMount } from 'svelte';
	import { feature } from '$lib/features';
	import { t, type Lang } from '$lib/i18n';

	let { placeId, lang }: { placeId: string; lang: Lang } = $props();
	const MAX = 3 * 1024 * 1024;
	let photos = $state<{ id: string }[]>([]);
	let me = $state<{ user: { name: string } | null; providers: string[] } | null>(null);
	let msg = $state('');
	let unavailable = $state(false);
	let busy = $state(false);

	// 上传前用 canvas 重新编码：丢掉 EXIF（含 GPS）等元数据，按方向信息转正，长边最多 2048 px。
	async function strip(f: File): Promise<File | null> {
		try {
			const bmp = await createImageBitmap(f, { imageOrientation: 'from-image' });
			const k = Math.min(1, 2048 / Math.max(bmp.width, bmp.height));
			const c = document.createElement('canvas');
			c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k);
			c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
			bmp.close();
						const blob = await new Promise<Blob | null>((ok) => c.toBlob(ok, f.type, 0.85));
			if (!blob) return null;
			const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : 'jpg';
			return new File([blob], `photo.${ext}`, { type: blob.type });
		} catch { return null; }
	}

	async function load() {
		try {
			const [r, m] = await Promise.all([fetch(`/api/photos?place_id=${encodeURIComponent(placeId)}`), fetch('/api/auth/me')]);
			if (!r.ok || !m.ok) { unavailable = true; return; }
			photos = (await r.json()).items; me = await m.json();
		} catch { unavailable = true; }
	}
	onMount(() => { if (feature('photos')) load(); });
	async function pick(e: Event) {
		const input = e.currentTarget as HTMLInputElement;
		const f = input.files?.[0];
		msg = '';
		if (!f) return;
		if (!['image/jpeg', 'image/png', 'image/webp'].includes(f.type)) { msg = t(lang, 'phType'); input.value = ''; return; }
		busy = true;
		const clean = await strip(f);
		if (!clean) { busy = false; input.value = ''; msg = t(lang, 'phType'); return; }
		if (clean.size > MAX) { busy = false; input.value = ''; msg = t(lang, 'phSize'); return; }
		const fd = new FormData(); fd.set('place_id', placeId); fd.set('file', clean);
		const r = await fetch('/api/photos', { method: 'POST', body: fd });
		busy = false; input.value = '';
		msg = r.ok ? t(lang, 'phPending') : r.status === 429 ? t(lang, 'revLimit') : r.status === 401 ? t(lang, 'revLogin') : t(lang, 'revError');
	}
	const ret = $derived(encodeURIComponent(`/${lang}/place/${placeId}`));
</script>

{#if feature('photos') && !unavailable}
	<section class="ph">
		<h2>{t(lang, 'phTitle')}</h2>
		<div class="grid">{#each photos as p}<img src="/api/photos/file?id={p.id}" alt="{t(lang, 'phTitle')}" loading="lazy" width="160" height="120" />{:else}<p class="sub">{t(lang, 'phNone')}</p>{/each}</div>
		{#if me?.user}
			<label class="up">{t(lang, 'phAdd')} <input type="file" accept="image/jpeg,image/png,image/webp" onchange={pick} disabled={busy} /></label>
		{:else if me}
			<p class="sub">{t(lang, 'revLogin')}</p>
			{#each me.providers as p}<a class="btn" href="/api/auth/login?provider={p}&return={ret}">{p === 'github' ? 'GitHub' : 'Google'}</a> {/each}
		{/if}
		{#if msg}<div class="sub" role="status">{msg}</div>{/if}
		<p class="sub">{t(lang, 'phNote')}</p>
	</section>
{/if}

<style>
	.ph { margin: 1rem 0; padding-top: 0.5rem; border-top: 1px solid #d1d5db; } h2 { font-size: 1.1rem; }
	.grid { display: flex; flex-wrap: wrap; gap: 0.5rem; } img { object-fit: cover; border-radius: 0.4rem; background: #e5e7eb; }
	.btn { border: 1px solid #9ca3af; border-radius: 0.4rem; padding: 0.3rem 0.7rem; text-decoration: none; color: inherit; min-height: 32px; display: inline-flex; align-items: center; }
	.sub { color: #4b5563; font-size: 0.85rem; } .up { display: block; margin: 0.5rem 0; }
</style>
