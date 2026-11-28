<script lang="ts">
	import { page } from '$app/state';
	import Seo from '$lib/components/Seo.svelte';
	import { FEE_COLOR, nowStatus } from '$lib/places';
	import { t, type Lang } from '$lib/i18n';

	let { data } = $props();
	const lang = $derived(page.params.lang as Lang);
	const title = $derived(`${t(lang, 'parkingIn')} ${data.commune.name}`);
	const free = $derived(data.items.filter((p) => nowStatus(p) === 'free').length);
	const desc = $derived(`${title} — ${data.items.length} ${t(lang, 'count')}, ${t(lang, 'tagline')}`);
</script>

<Seo {lang} path="/parking/{data.commune.slug}" {title} description={desc} />

<article>
	<a href="/{lang}">← {t(lang, 'back')}</a>
	<h1>{title}</h1>
	<p>{data.items.length} {t(lang, 'count')}{#if free} · {free} {t(lang, 'now_free').toLowerCase()}{/if}</p>
	<ul>
		{#each data.items as p}
			<li>
				<a href="/{lang}/place/{p.id}">{p.name}</a>
				<span class="badge" style="background:{FEE_COLOR[p.fee]}">{t(lang, p.fee)}</span>
				<span class="sub">{p.address ?? ''}</span>
			</li>
		{/each}
	</ul>
</article>

<style>
	article { max-width: 44rem; margin: 0 auto; padding: 1rem; overflow: auto; height: 100%; box-sizing: border-box; }
	li { margin: 0.5rem 0; } .sub { color: #6b7280; font-size: 0.85rem; display: block; }
	.badge { color: #fff; border-radius: 0.3rem; padding: 0.05rem 0.4rem; font-size: 0.75rem; margin-left: 0.4rem; }
</style>
