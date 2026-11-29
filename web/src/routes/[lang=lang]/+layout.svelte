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
	let open = $state(false);
	$effect(() => { page.url.pathname; open = false; });
	$effect(() => { document.documentElement.lang = lang; });
</script>

<header>
	<a class="brand" href="/{lang}">🅿️ {siteName(lang)}</a>
	<div class="right">
		<InstallApp {lang} />
		<button class="menu" aria-expanded={open} aria-label={t(lang, 'menu')} onclick={() => (open = !open)}>{open ? '✕' : '☰'}</button>
	</div>
	<nav hidden={!open} onclick={() => (open = false)} role="presentation">
			{#if feature('favorites')}<a href="/{lang}/favorites">★ {t(lang, 'favorites')}</a>{/if}
			<a href="/{lang}/faq">{t(lang, 'faq')}</a>
			<a href="/{lang}/data">{t(lang, 'opendata')}</a>
			<a href="/{lang}/legal">{t(lang, 'legal')}</a>
			<div class="langs">{#each LANGS as l}<a href="/{l}{rest}" class:active={l === lang} hreflang={l}>{LANG_NAMES[l]}</a>{/each}</div>
	</nav>
</header>
<ReminderScheduler {lang} />
<main>{@render children()}</main>

<style>
	:global(body) { display: flex; flex-direction: column; }
	header { position: relative; z-index: 10; display: flex; justify-content: space-between; align-items: center; padding: 0.3rem 0.8rem; background: #1d4ed8; flex: none; min-height: 2.6rem; }
	.brand { color: #fff; font-weight: 700; text-decoration: none; font-size: 1.05rem; }
	.right { display: flex; align-items: center; gap: 0.4rem; }
	.menu { border: 0; background: none; color: #fff; font-size: 1.5rem; line-height: 1; min-width: 44px; min-height: 40px; cursor: pointer; }
	nav { position: absolute; top: 100%; left: 0; right: 0; background: #1e40af; display: flex; flex-direction: column; padding: 0.3rem 0.8rem 0.6rem; box-shadow: 0 6px 12px rgb(0 0 0 / 0.25); }
	nav[hidden] { display: none; }
	nav a { color: #dbeafe; text-decoration: none; font-size: 1rem; padding: 0.6rem 0.2rem; }
	nav a.active { color: #fff; font-weight: 700; }
	.langs { display: flex; gap: 0.8rem; border-top: 1px solid rgb(255 255 255 / 0.25); margin-top: 0.3rem; }
	main { flex: 1; min-height: 0; position: relative; }
</style>
