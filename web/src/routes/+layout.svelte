<script lang="ts">
	let { children } = $props();
</script>

{@render children()}

<style>
	:global(html, body) { margin: 0; height: 100%; font-family: system-ui, sans-serif; color: #111827; }
	:global(a) { color: #1d4ed8; }
</style>
