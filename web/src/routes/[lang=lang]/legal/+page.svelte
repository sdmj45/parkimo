<script lang="ts">
	import { page } from '$app/state';
	import { LEGAL, CONTACT_EMAIL } from '$lib/legal';
	import Seo from '$lib/components/Seo.svelte';
	import { t, type Lang } from '$lib/i18n';

	const lang = $derived(page.params.lang as Lang);
	const doc = $derived(LEGAL[lang]);
</script>

<Seo {lang} path="/legal" title={doc.title} description={doc.sections[1].p[0]} />

<article>
	<a href="/{lang}">← {t(lang, 'back')}</a>
	<h1>{doc.title}</h1>
	<p class="upd">{doc.updated}</p>
	{#each doc.sections as s}
		<h2>{s.h}</h2>
		{#each s.p as para}<p>{para}</p>{/each}
	{/each}
	{#if CONTACT_EMAIL}<p>Contact : <a href="mailto:{CONTACT_EMAIL}">{CONTACT_EMAIL}</a></p>{/if}
</article>

<style>
	article { max-width: 44rem; margin: 0 auto; padding: 1rem; overflow: auto; height: 100%; box-sizing: border-box; line-height: 1.55; }
	h1 { font-size: 1.4rem; } h2 { font-size: 1.1rem; margin-top: 1.5rem; }
	.upd { color: #6b7280; font-size: 0.85rem; }
</style>
