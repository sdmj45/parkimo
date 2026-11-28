<script lang="ts">
	import { page } from '$app/state';
	import { onMount } from 'svelte';
	import { feature } from '$lib/features';
	import { favorites, toggleFavorite, type Fav } from '$lib/local';
	import { t, type Lang } from '$lib/i18n';

	const lang = $derived(page.params.lang as Lang);
	let list = $state<Fav[]>([]);
	onMount(() => (list = favorites()));
	const remove = (f: Fav) => { toggleFavorite(f); list = favorites(); };
</script>

<svelte:head><meta name="robots" content="noindex" /><title>{t(lang, 'favorites')}</title></svelte:head>
<article>
	<a href="/{lang}">← {t(lang, 'back')}</a>
	<h1>{t(lang, 'favorites')}</h1>
	{#if !feature('favorites')}<p>{t(lang, 'favOff')}</p>
	{:else if !list.length}<p>{t(lang, 'favEmpty')}</p>
	{:else}
		<ul>{#each list as f}<li><a href="/{lang}/place/{f.id}">{f.name}</a> <button onclick={() => remove(f)} aria-label={t(lang, 'favRemove')}>✕</button></li>{/each}</ul>
		<p class="sub">{t(lang, 'favNote')}</p>
	{/if}
</article>

<style>
	article { max-width: 40rem; margin: 0 auto; padding: 1rem; overflow: auto; height: 100%; box-sizing: border-box; }
	li { margin: 0.4rem 0; } button { font: inherit; cursor: pointer; min-width: 32px; min-height: 32px; }
	.sub { color: #4b5563; font-size: 0.85rem; }
</style>
