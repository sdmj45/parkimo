import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
	test: { exclude: ['e2e/**', 'node_modules/**'] },
	plugins: [sveltekit({ alias: { '$lib': 'src/lib' }, adapter: adapter({ fallback: '404.html' }), prerender: { handleHttpError: 'warn' }, inlineStyleThreshold: 20000 })]
});
