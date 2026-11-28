<script lang="ts">
	import { LANGS } from '$lib/i18n';
	import { SITE_NAME, SITE_URL } from '$lib/config';
	// path：不含语言前缀的路径，例如 "" 、"/legal"、"/place/xxx"
	let { lang, path, title, description }: { lang: string; path: string; title: string; description: string } = $props();
	const full = $derived(title === SITE_NAME ? title : `${title} · ${SITE_NAME}`);
</script>

<svelte:head>
	<title>{full}</title>
	<meta name="description" content={description} />
	<link rel="canonical" href="{SITE_URL}/{lang}{path}" />
	{#each LANGS as l}<link rel="alternate" hreflang={l} href="{SITE_URL}/{l}{path}" />{/each}
	<link rel="alternate" hreflang="x-default" href="{SITE_URL}/fr{path}" />
	<meta property="og:title" content={full} />
	<meta property="og:description" content={description} />
	<meta property="og:type" content="website" />
	<meta property="og:url" content="{SITE_URL}/{lang}{path}" />
	<meta property="og:site_name" content={SITE_NAME} />
</svelte:head>
