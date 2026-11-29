<script lang="ts">
	import { page } from '$app/state';
	import { FEE_COLOR, nowStatus } from '$lib/places';
	import { nextChange } from '$lib/rules';
	import { onMount } from 'svelte';
	import { clock, startClock } from '$lib/now.svelte';
	import { t, type Lang } from '$lib/i18n';
	import FeedbackForm from '$lib/components/FeedbackForm.svelte';
	import Seo from '$lib/components/Seo.svelte';
	import FeeCalc from '$lib/components/FeeCalc.svelte';
	import FavoriteButton from '$lib/components/FavoriteButton.svelte';
	import ReminderButton from '$lib/components/ReminderButton.svelte';
	import ReviewsSection from '$lib/components/ReviewsSection.svelte';
	import NavButtons from '$lib/components/NavButtons.svelte';
	import StreetPhoto from '$lib/components/StreetPhoto.svelte';
	import PhotosSection from '$lib/components/PhotosSection.svelte';
	import { placePoints, rateLabel, RATE_H } from '$lib/fee';
	import { SITE_URL } from '$lib/config';
	import { communeSlug } from '$lib/seo';

	let { data } = $props();
	const p = $derived(data.place);
	const lang = $derived(page.params.lang as Lang);
	const na = $derived(t(lang, 'noData'));
	const rates = $derived(Object.entries(p.rate ?? {}));
	onMount(startClock);
	const st = $derived(clock.t ? nowStatus(p, clock.t) : null);
	const nc = $derived(p.schedule && clock.t ? nextChange(p.schedule, clock.t) : null);
	const fmtTime = (d: Date) => d.toLocaleString(lang, { timeZone: 'Europe/Paris', weekday: 'short', hour: '2-digit', minute: '2-digit' });
	// schema.org：只写有依据的字段；免费与否仅在 fee 明确为 free 时标注
	const ld = $derived({
		'@context': 'https://schema.org', '@type': 'ParkingFacility', name: p.name, url: `${SITE_URL}/${lang}/place/${p.id}`,
		geo: { '@type': 'GeoCoordinates', latitude: p.lat, longitude: p.lon },
		address: { '@type': 'PostalAddress', ...(p.address ? { streetAddress: p.address } : {}), ...(p.commune ? { addressLocality: p.commune } : {}), addressCountry: 'FR' },
		...(p.spaces ? { maximumAttendeeCapacity: p.spaces } : {}),
		...(p.fee === 'free' ? { isAccessibleForFree: true } : p.fee === 'paid' ? { isAccessibleForFree: false } : {}),
		...(p.operator ? { brand: { '@type': 'Organization', name: p.operator } } : {}),
		...(p.sources?.some((s) => s.startsWith('http')) ? { sameAs: p.sources.filter((s) => s.startsWith('http')) } : {})
	});
	const host = (u: string) => { try { return new URL(u).hostname; } catch { return u; } };
</script>

<Seo {lang} jsonld={ld} path="/place/{p.id}" title={p.name} description="{p.name} — {p.commune ?? ''} · {t(lang, p.fee)} · {t(lang, 'tagline')}" />

<article>
	<a href="/{lang}">← {t(lang, 'back')}</a>
	{#if p.commune && communeSlug(p.commune)}<div><a href="/{lang}/parking/{communeSlug(p.commune)}">{t(lang, 'parkingIn')} {p.commune}</a></div>{/if}
	<h1>{p.name} <span class="badge" style="background:{FEE_COLOR[p.fee]}">{t(lang, p.fee)}</span></h1>
	<p class="now">{#if st}{t(lang, 'now_' + st)}{/if}{#if nc} · {t(lang, 'until')} {fmtTime(nc.at)} ({t(lang, 'now_' + nc.status)}){/if}</p>
	<NavButtons lat={p.lat} lon={p.lon} {lang} />
	<FavoriteButton id={p.id} name={p.name} {lang} />
	<ReminderButton name={p.name} {lang} />
	<dl>
		<dt>{t(lang, 'address')}</dt><dd>{p.address ?? na}{#if p.geo === 'geocoded-approx'} <em>({t(lang, 'approx')})</em>{/if}</dd>
		<dt>{t(lang, 'spaces')}</dt><dd>{p.spaces ?? na}</dd>
		<dt>{t(lang, 'hours')}</dt><dd>{p.hours ?? na}</dd>
		<dt>{t(lang, 'operator')}</dt><dd>{p.operator ?? na}</dd>
		{#if p.freeRule}<dt>{t(lang, 'rule')}</dt><dd>{p.freeRule}</dd>{/if}
		<dt>{t(lang, 'rate')}</dt>
		<dd>
			{#if rates.length}{#each rates.sort((a, b) => (RATE_H[a[0]] ?? 99) - (RATE_H[b[0]] ?? 99)) as [k, v]}<div>{rateLabel(k)}: {v} €</div>{/each}
			{:else}{p.rateNote ?? na}{/if}
		</dd>
		{#if placePoints(p).length}<dt>{t(lang, 'calcTitle')}</dt><dd><FeeCalc {lang} points={placePoints(p)} maxHours={24} /></dd>{/if}
		{#if p.notes}<dt>{t(lang, 'notes')}</dt><dd>{p.notes}</dd>{/if}
		<dt>{t(lang, 'confidence')}</dt><dd>{t(lang, p.confidence)}</dd>
		<dt>{t(lang, 'checked')}</dt><dd>{p.checked || na}</dd>
		<dt>{t(lang, 'sources')}</dt>
		<dd>{#each p.sources as s}<div>{#if s.startsWith('http')}<a href={s} target="_blank" rel="noopener noreferrer">{host(s)}</a>{:else}{s}{/if}</div>{/each}</dd>
	</dl>
	<StreetPhoto lat={p.lat} lon={p.lon} {lang} />
	<PhotosSection placeId={p.id} {lang} />
	<ReviewsSection placeId={p.id} {lang} />
	<FeedbackForm placeId={p.id} {lang} />
</article>

<style>
	article { max-width: 40rem; margin: 0 auto; padding: 1rem; overflow: auto; height: 100%; box-sizing: border-box; }
	h1 { font-size: 1.4rem; }
	.badge { color: #fff; border-radius: 0.3rem; padding: 0.1rem 0.5rem; font-size: 0.8rem; vertical-align: middle; }
	.now { font-weight: 600; }
	dl { display: grid; grid-template-columns: 8rem 1fr; gap: 0.5rem 1rem; }
	dt { color: #6b7280; } dd { margin: 0; }
</style>
