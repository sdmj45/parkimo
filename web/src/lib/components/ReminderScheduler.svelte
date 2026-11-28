<script lang="ts">
	import { onMount } from 'svelte';
	import { feature } from '$lib/features';
	import { dueNow, markFired } from '$lib/reminder';
	import { t, type Lang } from '$lib/i18n';

	let { lang }: { lang: Lang } = $props();
	async function notify(title: string, body: string) {
		try {
			const reg = await navigator.serviceWorker?.getRegistration();
			if (reg) return void (await reg.showNotification(title, { body, icon: '/icon.svg', tag: title }));
		} catch { /* 退回普通通知 */ }
		new Notification(title, { body, icon: '/icon.svg' });
	}
	function check() {
		if (typeof Notification === 'undefined' || Notification.permission !== 'granted') return;
		for (const r of dueNow()) {
			markFired(r.id);
			const left = Math.round((r.endAt - Date.now()) / 60_000);
			notify(t(lang, 'remNotifyTitle'), `${r.place} — ${left > 0 ? t(lang, 'remIn').replace('{n}', String(left)) : t(lang, 'remNow')}`);
		}
	}
	onMount(() => {
		if (!feature('reminders')) return;
		check();
		const id = setInterval(check, 30_000);
		const vis = () => document.visibilityState === 'visible' && check();
		document.addEventListener('visibilitychange', vis);
		return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); };
	});
</script>
