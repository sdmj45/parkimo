<script lang="ts">
	import { onMount } from 'svelte';
	import { goto } from '$app/navigation';
	import { LANGS, type Lang } from '$lib/i18n';

	onMount(() => {
		const pref = navigator.language.slice(0, 2) as Lang;
		goto(`/${LANGS.includes(pref) ? pref : 'fr'}`, { replaceState: true });
	});
</script>

<svelte:head><meta http-equiv="refresh" content="0; url=/fr" /></svelte:head>
<p style="padding:1rem"><a href="/fr">Français</a> · <a href="/en">English</a> · <a href="/zh">中文</a></p>
