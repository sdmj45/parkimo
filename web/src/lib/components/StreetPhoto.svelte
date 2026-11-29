<script lang="ts">
	import { onMount } from 'svelte';
	import { t, type Lang } from '$lib/i18n';
	import { MAPILLARY_TOKEN } from '$lib/config';
	import { mapillaryPhoto, type StreetPhoto } from '$lib/nav';
	let { lat, lon, lang }: { lat: number; lon: number; lang: Lang } = $props();
	let photo = $state<StreetPhoto | null>(null);
	// 未配置 token 或附近没有照片时什么都不显示
	onMount(async () => { if (MAPILLARY_TOKEN) photo = await mapillaryPhoto(lat, lon, MAPILLARY_TOKEN); });
</script>

{#if photo}
	<figure>
		<a href="https://www.mapillary.com/app/?pKey={photo.id}" target="_blank" rel="noopener noreferrer"><img src={photo.url} alt={t(lang, 'streetView')} loading="lazy" /></a>
		<figcaption>{t(lang, 'streetView')} · Mapillary (CC BY-SA){photo.capturedAt ? ` · ${photo.capturedAt}` : ''}</figcaption>
	</figure>
{/if}

<style>
	figure { margin: 0.6rem 0; } img { width: 100%; max-height: 18rem; object-fit: cover; border-radius: 0.5rem; }
	figcaption { color: #6b7280; font-size: 0.8rem; }
</style>
