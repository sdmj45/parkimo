<script lang="ts">
	import { page } from '$app/state';
	import { LANGS, LANG_NAMES, t, type Lang } from '$lib/i18n';
	import { siteName } from '$lib/config';
	import { feature } from '$lib/features';
	import InstallApp from '$lib/components/InstallApp.svelte';
	import ReminderScheduler from '$lib/components/ReminderScheduler.svelte';

	let { children } = $props();
	const lang = $derived(page.params.lang as Lang);
	const rest = $derived(page.url.pathname.replace(/^\/(fr|en|zh)/, ''));
	$effect(() => { document.documentElement.lang = lang; });
</script>

<header>
	<a class="brand" href="/{lang}">🅿️ {siteName(lang)}</a>
	<nav>
		{#if feature('favorites')}<a href="/{lang}/favorites">★ {t(lang, 'favorites')}</a>{/if}
		<a href="/{lang}/faq">{t(lang, 'faq')}</a>
		<a href="/{lang}/data">{t(lang, 'opendata')}</a>
		<a href="/{lang}/legal">{t(lang, 'legal')}</a>
		<InstallApp {lang} />
		{#each LANGS as l}
			<a href="/{l}{rest}" class:active={l === lang} hreflang={l}>{LANG_NAMES[l]}</a>
		{/each}
	</nav>
</header>
<ReminderScheduler {lang} />
<main>{@render children()}</main>

<style>
	:global(body) { display: flex; flex-direction: column; }
	header { position: relative; display: flex; justify-content: space-between; align-items: center; padding: 0.5rem 1rem; background: #1d4ed8; flex: none; }
	.brand { color: #fff; font-weight: 700; text-decoration: none; font-size: 1.1rem; }
	nav a { color: #dbeafe; margin-left: 0.25rem; text-decoration: none; font-size: 0.9rem; display: inline-block; min-width: 24px; min-height: 24px; padding: 0.3rem 0.45rem; text-align: center; }
	nav a.active { color: #fff; font-weight: 700; }
	main { flex: 1; min-height: 0; position: relative; }
</style>
