<script lang="ts">
	import { onMount } from 'svelte';
	import { feature } from '$lib/features';
	import { t, type Lang } from '$lib/i18n';

	let { placeId, lang }: { placeId: string; lang: Lang } = $props();
	type Rev = { rating: number; comment: string; name: string; created_at: string };
	let data = $state<{ count: number; average: number | null; items: Rev[] } | null>(null);
	let me = $state<{ user: { name: string } | null; providers: string[] } | null>(null);
	let rating = $state(5);
	let comment = $state('');
	let msg = $state('');
	let unavailable = $state(false);

	async function load() {
		try {
			const [r, m] = await Promise.all([fetch(`/api/reviews?place_id=${encodeURIComponent(placeId)}`), fetch('/api/auth/me')]);
			if (!r.ok || !m.ok) { unavailable = true; return; }
			data = await r.json(); me = await m.json();
		} catch { unavailable = true; }
	}
	onMount(() => { if (feature('reviews')) load(); });
	async function send() {
		msg = '';
		const r = await fetch('/api/reviews', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ place_id: placeId, rating, comment }) });
		msg = r.ok ? t(lang, 'revPending') : r.status === 429 ? t(lang, 'revLimit') : r.status === 401 ? t(lang, 'revLogin') : t(lang, 'revError');
		if (r.ok) comment = '';
	}
	async function logout() { await fetch('/api/auth/logout', { method: 'POST' }); await load(); }
	const ret = $derived(encodeURIComponent(`/${lang}/place/${placeId}`));
	const stars = (n: number) => '★'.repeat(n) + '☆'.repeat(5 - n);
</script>

{#if feature('reviews') && !unavailable}
	<section class="rev">
		<h2>{t(lang, 'revTitle')}{#if data?.average} · {data.average}/5 ({data.count}){/if}</h2>
		{#if data}
			{#each data.items as r}<div class="item"><span class="stars" aria-label="{r.rating}/5">{stars(r.rating)}</span> <strong>{r.name}</strong>{#if r.comment}<p>{r.comment}</p>{/if}</div>
			{:else}<p class="sub">{t(lang, 'revNone')}</p>{/each}
		{/if}
		{#if me?.user}
			<div class="form">
				<label>{t(lang, 'revRating')} <select bind:value={rating}>{#each [5, 4, 3, 2, 1] as n}<option value={n}>{n} ★</option>{/each}</select></label>
				<textarea rows="3" maxlength="1000" placeholder={t(lang, 'revComment')} bind:value={comment}></textarea>
				<button onclick={send}>{t(lang, 'revSend')}</button>
				<button class="link" onclick={logout}>{t(lang, 'revLogout')} ({me.user.name})</button>
				{#if msg}<div class="sub" role="status">{msg}</div>{/if}
			</div>
		{:else if me}
			<p class="sub">{t(lang, 'revLogin')}</p>
			{#each me.providers as p}<a class="btn" href="/api/auth/login?provider={p}&return={ret}">{p === 'github' ? 'GitHub' : 'Google'}</a> {/each}
		{/if}
		<p class="sub">{t(lang, 'revNote')}</p>
	</section>
{/if}

<style>
	.rev { margin: 1rem 0; padding-top: 0.5rem; border-top: 1px solid #d1d5db; }
	h2 { font-size: 1.1rem; } .item p { margin: 0.2rem 0 0.6rem; } .stars { color: #b45309; }
	.form { display: grid; gap: 0.4rem; max-width: 30rem; } textarea, select, button { font: inherit; }
	.btn, button { border: 1px solid #9ca3af; border-radius: 0.4rem; padding: 0.3rem 0.7rem; background: #fff; color: inherit; text-decoration: none; min-height: 32px; display: inline-flex; align-items: center; cursor: pointer; }
	.link { border: none; justify-self: start; text-decoration: underline; } .sub { color: #4b5563; font-size: 0.85rem; }
</style>
