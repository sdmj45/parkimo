<script lang="ts">
	import { page } from '$app/state';
	import Seo from '$lib/components/Seo.svelte';
	import { FAQ, FAQ_TITLE } from '$lib/faq';
	import { t, type Lang } from '$lib/i18n';

	const lang = $derived(page.params.lang as Lang);
	const qa = $derived(FAQ[lang]);
	const host = (u: string) => new URL(u).hostname;
	const ld = $derived({
		'@context': 'https://schema.org', '@type': 'FAQPage', inLanguage: lang,
		mainEntity: qa.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } }))
	});
</script>

<Seo {lang} path="/faq" title={FAQ_TITLE[lang]} description={qa[0].a} jsonld={ld} />

<article>
	<a href="/{lang}">← {t(lang, 'back')}</a>
	<h1>{FAQ_TITLE[lang]}</h1>
	{#each qa as x}
		<h2>{x.q}</h2>
		<p>{x.a}</p>
		{#if x.sources.length}<p class="src">{t(lang, 'sources')} : {#each x.sources as s}<a href={s} target="_blank" rel="noopener noreferrer">{host(s)}</a>{' '}{/each}</p>{/if}
	{/each}
</article>

<style>
	article { max-width: 44rem; margin: 0 auto; padding: 1rem; overflow: auto; height: 100%; box-sizing: border-box; line-height: 1.55; }
	h1 { font-size: 1.4rem; } h2 { font-size: 1.1rem; margin-top: 1.5rem; } .src { color: #6b7280; font-size: 0.85rem; }
</style>
