import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { defineConfig } from 'vite';

export default defineConfig({
	plugins: [sveltekit({ alias: { '$lib': 'src/lib' }, adapter: adapter({ fallback: '404.html' }), prerender: { handleHttpError: 'warn' } })]
});
