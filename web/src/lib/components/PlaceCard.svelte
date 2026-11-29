<script lang="ts">
	import type { Snippet } from 'svelte';
	import { t, type Lang } from '$lib/i18n';
	import NavButtons from './NavButtons.svelte';

	// 所有类型（停车场、路边路段/面/点、充电桩、无障碍、送货区）共用的详情卡片
	let { lang, title, badge, lines = [], fold, lat, lon, onclose, extra }: { fold?: { label: string; text: string }; lang: Lang; title: string; badge?: { text: string; color: string }; lines?: string[]; lat: number; lon: number; onclose: () => void; extra?: Snippet } = $props();
</script>

<div class="card">
	<button class="cx" onclick={onclose} aria-label={t(lang, 'close')}>×</button>
	<div class="h"><strong>{title}</strong>{#if badge}<span class="badge" style="background:{badge.color}">{badge.text}</span>{/if}</div>
	{#each lines.filter(Boolean) as l}<div class="sub">{l}</div>{/each}
	{#if fold?.text}<details class="fold"><summary>{fold.label}</summary><div>{fold.text}</div></details>{/if}
	<NavButtons {lat} {lon} {lang} />
	{#if extra}{@render extra()}{/if}
</div>

<style>
	.card { position: relative; padding: 0.6rem 0.7rem; border-bottom: 1px solid #e5e7eb; }
	.h { padding-right: 2.2rem; }
	.cx { position: absolute; top: 0.2rem; right: 0.3rem; border: 0; background: none; font-size: 1.6rem; line-height: 1; padding: 0.3rem 0.6rem; cursor: pointer; }
	.badge { color: #fff; border-radius: 0.3rem; padding: 0.05rem 0.4rem; font-size: 0.75rem; margin-left: 0.4rem; white-space: nowrap; }
	.fold { margin: 0.2rem 0; font-size: 0.8rem; color: #6b7280; }
	.fold summary { cursor: pointer; }
	.fold div { margin-top: 0.15rem; white-space: pre-wrap; }
	.sub { color: #6b7280; font-size: 0.85rem; margin: 0.2rem 0; }
</style>
