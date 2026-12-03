<script lang="ts">
	import { onMount } from 'svelte';
	import { t, type Lang } from '$lib/i18n';
	import { TURNSTILE_SITEKEY } from '$lib/config';

	let { placeId, lang, lat, lon }: { placeId: string; lang: Lang; lat?: number; lon?: number } = $props(); // lat/lon：街段反馈带位置，后台据此在地图上定位
	let kind = $state('wrong_info');
	let message = $state('');
	let fee = $state(''); // 可选：结构化建议（收费情况），多名独立用户一致时可自动采纳
	let contact = $state('');
	let website = $state(''); // 蜜罐，真人不会填
	let token = $state('');
	let status = $state<'idle' | 'sending' | 'done' | 'error'>('idle');
	let widget = $state<HTMLDivElement>();

	let loaded = $state(false);
	onMount(() => {
		if (!TURNSTILE_SITEKEY) return;
		const s = document.createElement('script');
		s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
		s.async = true;
		s.onload = () => (loaded = true);
		document.head.appendChild(s);
	});
	// 表单在 <details> 展开且脚本加载后才渲染验证组件
	$effect(() => {
		if (loaded && widget && !widget.hasChildNodes()) {
			(window as any).turnstile.render(widget, { sitekey: TURNSTILE_SITEKEY, callback: (tk: string) => (token = tk) });
		}
	});

	async function submit(e: Event) {
		e.preventDefault();
		status = 'sending';
		try {
			const r = await fetch('/api/feedback', {
				method: 'POST', headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ place_id: placeId, kind, message, contact, lang, website, token, lat, lon, ...(fee ? { field: 'fee', value: fee } : {}) })
			});
			status = r.ok ? 'done' : 'error';
		} catch {
			status = 'error';
		}
	}
</script>

<details>
	<summary>{t(lang, 'feedback')}</summary>
	{#if !TURNSTILE_SITEKEY}
		<p class="muted">{t(lang, 'feedbackSoon')}</p>
	{:else if status === 'done'}
		<p>{t(lang, 'fbThanks')}</p>
	{:else}
		<form onsubmit={submit}>
			<select bind:value={kind}>
				{#each ['wrong_info', 'closed', 'missing', 'other'] as k}<option value={k}>{t(lang, 'fb_' + k)}</option>{/each}
			</select>
			<select bind:value={fee}>
				<option value="">{t(lang, 'fbFee')}</option>
				{#each ['free', 'conditional', 'paid'] as f}<option value={f}>{t(lang, 'fbFee_' + f)}</option>{/each}
			</select>
			<textarea bind:value={message} maxlength="2000" rows="4" placeholder={t(lang, 'fbMessage')}></textarea>
			<input bind:value={contact} maxlength="200" placeholder={t(lang, 'fbContact')} />
			<input class="hp" bind:value={website} tabindex="-1" autocomplete="off" aria-hidden="true" />
			<div bind:this={widget}></div>
			<button class="send" disabled={!token || status === 'sending' || (!fee && message.trim().length < 3)}>{t(lang, 'fbSend')}</button>
			{#if status === 'error'}<p class="err">{t(lang, 'fbError')}</p>{/if}
		</form>
	{/if}
</details>

<style>
	form { display: flex; flex-direction: column; gap: 0.5rem; max-width: 28rem; margin-top: 0.5rem; }
	textarea, input, select { font: inherit; padding: 0.4rem; }
	.hp { position: absolute; left: -9999px; }
	.muted { color: #6b7280; font-size: 0.9rem; } .err { color: #dc2626; }
	summary { cursor: pointer; color: #1d4ed8; }
	.send { align-self: stretch; padding: 0.8rem 1.2rem; font: inherit; font-size: 1.05rem; font-weight: 700; color: #fff; background: #1d4ed8; border: 0; border-radius: 0.75rem; cursor: pointer; box-shadow: 0 2px 6px rgba(29, 78, 216, 0.3); }
	.send:hover:not(:disabled) { background: #1e40af; } .send:disabled { opacity: 0.45; cursor: not-allowed; box-shadow: none; }
</style>
