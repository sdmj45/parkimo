<script lang="ts">
	import { CF_ANALYTICS_TOKEN } from '$lib/config';
	let { children } = $props();
</script>

<svelte:head>
	{#if CF_ANALYTICS_TOKEN}<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon={JSON.stringify({ token: CF_ANALYTICS_TOKEN })}></script>{/if}
</svelte:head>

{@render children()}

<style>
	:global(html, body) { margin: 0; height: 100%; font-family: system-ui, sans-serif; color: #111827; }
	:global(a) { color: #1d4ed8; }
</style>
