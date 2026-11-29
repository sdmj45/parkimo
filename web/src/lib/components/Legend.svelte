<script lang="ts">
	import { onMount } from 'svelte';
	import { t, type Lang } from '$lib/i18n';
	import { FEE_COLOR } from '$lib/places';
	import { KINDS, drawIcon, type Kind } from '$lib/mapIcons';
	let { lang }: { lang: Lang } = $props();
	let imgs = $state<Partial<Record<Kind, string>>>({});
	// 与地图使用同一套绘制函数，图例和地图图标保证一致
	onMount(() => {
		for (const k of KINDS) {
			const d = drawIcon(k, '#6b7280', 1), c = document.createElement('canvas');
			c.width = d.width; c.height = d.height; c.getContext('2d')!.putImageData(d, 0, 0);
			imgs[k] = c.toDataURL();
		}
	});
</script>

<details class="legend">
	<summary>{t(lang, 'legend')}</summary>
	<ul>
		{#each KINDS as k}<li>{#if imgs[k]}<img src={imgs[k]} width="22" height="22" alt="" />{:else}<span class="ph"></span>{/if}{t(lang, 'kind_' + k)}</li>{/each}
		<li><span class="cl">12</span>{t(lang, 'legendCluster')}</li>
	</ul>
	<div class="fees">{#each ['free', 'conditional', 'paid', 'unknown'] as f}<span><i style="background:{FEE_COLOR[f]}"></i>{t(lang, f)}</span>{/each}</div>
</details>

<style>
	.legend { position: absolute; left: 0.5rem; bottom: 1.5rem; z-index: 2; background: #fff; border-radius: 0.5rem; padding: 0.35rem 0.6rem; box-shadow: 0 1px 6px rgb(0 0 0 / 0.25); font-size: 0.8rem; max-width: 17rem; }
	summary { cursor: pointer; font-weight: 600; }
	ul { list-style: none; margin: 0.4rem 0; padding: 0; display: grid; gap: 0.2rem; }
	li { display: flex; align-items: center; gap: 0.4rem; }
	.ph { width: 22px; height: 22px; }
	.cl { width: 22px; height: 22px; border-radius: 50%; background: #1d4ed8; color: #fff; display: inline-flex; align-items: center; justify-content: center; font-size: 0.7rem; border: 2px solid #fff; box-sizing: border-box; box-shadow: 0 0 2px rgb(0 0 0 / 0.4); }
	.fees { display: flex; flex-wrap: wrap; gap: 0.2rem 0.7rem; }
	.fees span { display: inline-flex; align-items: center; gap: 0.25rem; }
	.fees i { width: 0.7rem; height: 0.7rem; border-radius: 50%; display: inline-block; }
</style>
