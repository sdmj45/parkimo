<script lang="ts">
	import { onMount } from 'svelte';
	import { t, type Lang } from '$lib/i18n';
	let { lang }: { lang: Lang } = $props();
	type BIP = Event & { prompt: () => Promise<void>; userChoice: Promise<{ outcome: string }> };
	let deferred = $state<BIP | null>(null);
	let ios = $state(false);
	let hint = $state(false);
	let show = $state(false);
	onMount(() => {
		const standalone = matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true;
		if (standalone) return;
		show = true;
		ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
		const on = (e: Event) => { e.preventDefault(); deferred = e as BIP; };
		const done = () => { deferred = null; show = false; hint = false; };
		addEventListener('beforeinstallprompt', on);
		addEventListener('appinstalled', done);
		return () => { removeEventListener('beforeinstallprompt', on); removeEventListener('appinstalled', done); };
	});
	async function install() {
		if (deferred) { const d = deferred; deferred = null; await d.prompt(); await d.userChoice.catch(() => null); }
		else hint = !hint;
	}
</script>

{#if show}
	<button class="inst" onclick={install}>⬇ {t(lang, 'install')}</button>
	{#if hint}<div class="hint" role="status">{ios ? t(lang, 'iosInstall') : t(lang, 'installManual')}</div>{/if}
{/if}

<style>
	.inst { color: #fff; background: rgb(255 255 255 / 0.18); border: 1px solid rgb(255 255 255 / 0.5); border-radius: 999px; padding: 0.25rem 0.7rem; font: inherit; font-size: 0.85rem; cursor: pointer; margin-left: 0.25rem; }
	.hint { position: absolute; top: 100%; left: 0.5rem; right: 0.5rem; z-index: 5; background: #111827; color: #fff; padding: 0.6rem 0.8rem; border-radius: 0.5rem; font-size: 0.9rem; }
</style>
