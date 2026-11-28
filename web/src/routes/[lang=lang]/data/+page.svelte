<script lang="ts">
	let { data } = $props();
		import { page } from '$app/state';
	import Seo from '$lib/components/Seo.svelte';
	import { SITE_NAME, siteName } from '$lib/config';
	import { t, type Lang } from '$lib/i18n';

	const lang = $derived(page.params.lang as Lang);
	const L = $derived({
		fr: { title: 'Données ouvertes', intro: `Téléchargez la base des lieux de stationnement de ${siteName('fr')} (${data.count} lieux). Licence ODbL 1.0 : vous pouvez copier, adapter et redistribuer à condition de citer la source et de partager sous la même licence.`, attr: 'Attribution à reprendre', fields: 'Chaque ligne comporte sources, date de vérification et niveau de fiabilité. Les champs inconnus sont vides.' },
		en: { title: 'Open data', intro: `Download the ${siteName('en')} parking database (${data.count} places). ODbL 1.0 licence: you may copy, adapt and redistribute provided you credit the source and share alike.`, attr: 'Attribution to use', fields: 'Every row has sources, check date and confidence level. Unknown fields are empty.' },
		zh: { title: '开放数据', intro: `下载 ${siteName('zh')} 的停车地点数据库（${data.count} 个地点）。采用 ODbL 1.0 许可：可复制、改编、再分发，但须署名并以相同许可共享。`, attr: '请使用的署名', fields: '每条记录含来源、核对日期和置信度；未知字段留空。' }
	});
	const c = $derived(L[lang]);
</script>

<Seo {lang} path="/data" title={c.title} description={c.intro} />

<article>
	<a href="/{lang}">← {t(lang, 'back')}</a>
	<h1>{c.title}</h1>
	<p>{c.intro}</p>
	<ul>
		<li><a href="/data/places.geojson" download>places.geojson</a></li>
		<li><a href="/data/places.csv" download>places.csv</a></li>
	</ul>
	<p>{c.fields}</p>
	<h2>{c.attr}</h2>
	<pre>{SITE_NAME}, ODbL 1.0 — contains OpenStreetMap data © OpenStreetMap contributors; City of Paris, Île-de-France Mobilités, data.gouv.fr</pre>
	<p><a href="/{lang}/legal">{t(lang, 'legal')}</a></p>
</article>

<style>
	article { max-width: 44rem; margin: 0 auto; padding: 1rem; overflow: auto; height: 100%; box-sizing: border-box; line-height: 1.55; }
	pre { white-space: pre-wrap; background: #f3f4f6; padding: 0.6rem; border-radius: 0.4rem; font-size: 0.85rem; }
</style>
