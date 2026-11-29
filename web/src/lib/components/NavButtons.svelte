<script lang="ts">
	import { onMount } from 'svelte';
	import { t, type Lang } from '$lib/i18n';
	import { navUrl, streetViewUrl, defaultApp, type NavApp } from '$lib/nav';
	let { lat, lon, lang }: { lat: number; lon: number; lang: Lang } = $props();
	let main = $state<NavApp>('google');
	onMount(() => (main = defaultApp()));
	const apps: NavApp[] = ['google', 'apple', 'waze'];
	const others = $derived(apps.filter((a) => a !== main));
</script>

<div class="nav">
	<a class="go" href={navUrl(main, lat, lon)} target="_blank" rel="noopener noreferrer">➤ {t(lang, 'navigate')} <small>({t(lang, 'nav_' + main)})</small></a>
	{#each others as a}<a class="alt" href={navUrl(a, lat, lon)} target="_blank" rel="noopener noreferrer">{t(lang, 'nav_' + a)}</a>{/each}
	<a class="alt" href={streetViewUrl(lat, lon)} target="_blank" rel="noopener noreferrer">{t(lang, 'streetView')}</a>
</div>

<style>
	.nav { display: flex; flex-wrap: wrap; gap: 0.35rem; align-items: center; margin: 0.4rem 0; }
	a { text-decoration: none; border-radius: 999px; padding: 0.3rem 0.8rem; font-size: 0.85rem; }
	.go { background: #1d4ed8; color: #fff; font-weight: 600; }
	.go small { font-weight: 400; opacity: 0.85; }
	.alt { border: 1px solid #d1d5db; color: #1f2937; background: #fff; }
</style>
