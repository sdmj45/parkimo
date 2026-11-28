<script lang="ts">
	import { onMount } from 'svelte';
	import { feature } from '$lib/features';
	import { addReminder, removeReminder, reminders, LEADS, type Reminder } from '$lib/reminder';
	import { t, type Lang } from '$lib/i18n';

	let { name, lang }: { name: string; lang: Lang } = $props();
	let hours = $state(2);
	let lead = $state(15);
	let list = $state<Reminder[]>([]);
	let msg = $state('');
	const refresh = () => (list = reminders().filter((r) => r.endAt > Date.now() && !r.fired));
	onMount(refresh);
	async function set() {
		msg = '';
		if (typeof Notification !== 'undefined' && Notification.permission === 'default') await Notification.requestPermission();
		if (typeof Notification === 'undefined' || Notification.permission === 'denied') msg = t(lang, 'remNoPerm');
		const r = addReminder(name, Date.now() + hours * 3_600_000, lead);
		if (r) { refresh(); if (!msg) msg = t(lang, 'remSet'); }
	}
	const fmt = (ms: number) => new Date(ms).toLocaleTimeString(lang, { timeZone: 'Europe/Paris', hour: '2-digit', minute: '2-digit' });
</script>

{#if feature('reminders')}
	<section class="rem">
		<strong>{t(lang, 'remTitle')}</strong>
		<div class="row">
			<label>{t(lang, 'calcDuration')} <select bind:value={hours}>{#each [0.5, 1, 1.5, 2, 3, 4, 6] as h}<option value={h}>{h} h</option>{/each}</select></label>
			<label>{t(lang, 'remLead')} <select bind:value={lead}>{#each LEADS as l}<option value={l}>{l} min</option>{/each}</select></label>
			<button onclick={set}>{t(lang, 'remSetBtn')}</button>
		</div>
		{#if msg}<div class="sub" role="status">{msg}</div>{/if}
		{#each list as r}<div class="sub">⏰ {r.place} · {fmt(r.endAt)} <button class="x" onclick={() => { removeReminder(r.id); refresh(); }} aria-label={t(lang, 'favRemove')}>✕</button></div>{/each}
		<div class="sub">{t(lang, 'remNote')}</div>
	</section>
{/if}

<style>
	.rem { margin: 0.75rem 0; padding: 0.5rem; border: 1px solid #d1d5db; border-radius: 0.4rem; }
	.row { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.4rem 0; }
	select, button { font: inherit; min-height: 32px; }
	.sub { color: #4b5563; font-size: 0.85rem; } .x { min-width: 32px; }
</style>
