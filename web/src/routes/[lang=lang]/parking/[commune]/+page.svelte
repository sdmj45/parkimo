<script lang="ts">
	import FeeCalc from '$lib/components/FeeCalc.svelte';
	import { streetPoints } from '$lib/fee';
	import { page } from '$app/state';
	import Seo from '$lib/components/Seo.svelte';
	import { FEE_COLOR, nowStatus } from '$lib/places';
	import { t, type Lang } from '$lib/i18n';
	import { streetRuleFor, visitorPrices } from '$lib/seo';
	import { statusAt } from '$lib/rules';
	import { onMount } from 'svelte';
	import { clock, startClock } from '$lib/now.svelte';
	onMount(startClock);

	let { data } = $props();
	const lang = $derived(page.params.lang as Lang);
	const title = $derived(`${t(lang, 'parkingIn')} ${data.commune.name}`);
	const free = $derived(clock.t ? data.items.filter((p) => nowStatus(p, clock.t!) === 'free').length : 0);
	const street = $derived(streetRuleFor(data.commune.name));
	const vp = $derived(street ? visitorPrices(street, data.commune.name) : undefined);
	const desc = $derived(data.items.length ? `${title} — ${data.items.length} ${t(lang, 'count')}, ${t(lang, 'tagline')}` : `${street?.label ?? title} — ${street?.note.split('. ')[0] ?? ''}`);
</script>

<Seo {lang} path="/parking/{data.commune.slug}" {title} description={desc} />

<article>
	<a href="/{lang}">← {t(lang, 'back')}</a>
	<h1>{title}</h1>
	{#if data.items.length}<p>{data.items.length} {t(lang, 'count')}{#if free} · {free} {t(lang, 'now_free').toLowerCase()}{/if}</p>{/if}
	{#if street}
		<section class="street">
			<strong>{street.label}</strong>{#if clock.t && street.schedule} — {t(lang, 'now_' + statusAt(street.schedule, clock.t))}{/if}
			<p>{street.note}</p>
			{#if vp}
				<table>
					<caption>{vp.zone.label} · {t(lang, 'visitorRate')} (max {vp.price.max_hours} h)</caption>
					<thead><tr>{#each Object.keys(vp.zone.visitor) as h}<th>{h} h</th>{/each}</tr></thead>
					<tbody><tr>{#each Object.values(vp.zone.visitor) as v}<td>{v.toLocaleString(lang, { minimumFractionDigits: v % 1 ? 2 : 0 })} €</td>{/each}</tr></tbody>
				</table>
				<FeeCalc {lang} points={streetPoints(vp.zone.visitor)} maxHours={vp.price.max_hours} />
			{/if}
			<div class="sub">{#each street.sources as s}<a href={s} target="_blank" rel="noopener noreferrer">{new URL(s).hostname}</a> {/each}· {t(lang, 'checked')} {street.checked}</div>
		</section>
	{/if}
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
	table { border-collapse: collapse; margin: 0.4rem 0; font-size: 0.9rem; } caption { text-align: left; font-weight: 600; } th, td { border: 1px solid #cbd5e1; padding: 0.2rem 0.5rem; text-align: center; }
	.street .sub { color: #4b5563; }
	.street { background: #eff6ff; border-radius: 0.5rem; padding: 0.6rem; margin: 0.5rem 0; }
	li { margin: 0.5rem 0; } .sub { color: #6b7280; font-size: 0.85rem; display: block; }
	.badge { color: #fff; border-radius: 0.3rem; padding: 0.05rem 0.4rem; font-size: 0.75rem; margin-left: 0.4rem; }
</style>
