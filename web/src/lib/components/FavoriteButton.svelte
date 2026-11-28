<script lang="ts">
	import { onMount } from 'svelte';
	import { feature } from '$lib/features';
	import { isFavorite, toggleFavorite } from '$lib/local';
	import { t, type Lang } from '$lib/i18n';

	let { id, name, lang }: { id: string; name: string; lang: Lang } = $props();
	let fav = $state(false);
	$effect(() => { fav = typeof localStorage === 'undefined' ? false : isFavorite(id); });
	onMount(() => { fav = isFavorite(id); });
</script>

{#if feature('favorites')}
	<button class="fav" aria-pressed={fav} onclick={() => (fav = toggleFavorite({ id, name }))}>{fav ? '★' : '☆'} {t(lang, fav ? 'favRemove' : 'favAdd')}</button>
{/if}

<style>
	.fav { font: inherit; border: 1px solid #9ca3af; background: #fff; border-radius: 0.4rem; padding: 0.25rem 0.6rem; cursor: pointer; min-height: 32px; }
	.fav[aria-pressed='true'] { background: #fef3c7; border-color: #b45309; }
</style>
