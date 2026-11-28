declare const process: { env: Record<string, string | undefined> };
import { defineConfig } from '@playwright/test';

// 本地/云端：设置 PW_CHROMIUM=/opt/pw-browsers/chromium 使用预装浏览器；CI 里先 `npx playwright install chromium`
export default defineConfig({
	testDir: 'e2e',
	timeout: 30_000,
	retries: 0,
	use: { baseURL: 'http://localhost:4173', launchOptions: { executablePath: process.env.PW_CHROMIUM || undefined, args: ['--no-sandbox'] } },
	webServer: { command: 'VITE_FEATURES=favorites,remember,reminders,reviews,photos npm run build && npm run preview -- --port 4173', port: 4173, reuseExistingServer: true, timeout: 180_000 }
});
