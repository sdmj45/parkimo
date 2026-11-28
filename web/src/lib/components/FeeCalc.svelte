<script lang="ts">
	import { estimate, DURATIONS, type PricePoint } from '$lib/fee';
	import { t, type Lang } from '$lib/i18n';

	let { lang, points, maxHours, compact = false }: { lang: Lang; points: PricePoint[]; maxHours?: number; compact?: boolean } = $props();
	let hours = $state(2);
	const options = $derived(DURATIONS.filter((d) => maxHours === undefined || d <= maxHours));
	const est = $derived(estimate(hours, points, maxHours));
	const f = (n: number) => n.toLocaleString(lang, { minimumFractionDigits: 0, maximumFractionDigits: 2 });
	const label = (d: number) => (d < 1 ? `${d * 60} min` : `${f(d)} h`);
</script>

{#if points.length}
	<div class="calc" class:compact>
		<label>{t(lang, compact ? 'calcDuration' : 'calcTitle')}
			<select bind:value={hours}>{#each options as d}<option value={d}>{label(d)}</option>{/each}</select>
		</label>
		<output>
			{#if !est}{t(lang, 'calcNone')}
			{:else if est.exact}{t(lang, 'calcExact')} : <strong>{f(est.min)} €</strong>
			{:else}{t(lang, 'calcBetween').replace('{a}', f(est.min)).replace('{b}', f(est.max))}{/if}
		</output>
		{#if !compact}<small>{t(lang, 'calcNote')}</small>{/if}
	</div>
{/if}

<style>
	.calc { display: flex; flex-wrap: wrap; gap: 0.5rem; align-items: center; margin: 0.5rem 0; }
	.calc small { flex-basis: 100%; color: #4b5563; }
	.compact { margin: 0.25rem 0 0; font-size: 0.85rem; }
	select { font: inherit; padding: 0.15rem; }
</style>
