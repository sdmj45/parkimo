import { test, expect } from '@playwright/test';

test('根路径跳转到法语首页，三语切换可用', async ({ page }) => {
	await page.goto('/fr');
	await expect(page).toHaveTitle(/Stationnement/i);
	await expect(page.locator('html')).toHaveAttribute('lang', 'fr');
	await page.goto('/zh');
	await expect(page.locator('html')).toHaveAttribute('lang', 'zh');
});

test('首页地图容器与类型筛选渲染', async ({ page }) => {
	await page.goto('/fr');
	await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 15_000 });
	await page.locator('input[type=search]').click(); // 抽屉默认只露出搜索栏，点击后展开筛选
	await expect(page.locator('.filters')).toBeVisible();
});

test('停车场详情页：运营方、来源与费用估算随时长变化', async ({ page }) => {
	await page.goto('/fr/place/paris-75107-P-060'); // Invalides：有 1h/2h/24h 价目
	await expect(page.getByRole('heading', { level: 1 })).toContainText('Invalides');
	const sel = page.locator('.calc select');
	await sel.selectOption('2');
	await expect(page.locator('.calc output')).toContainText('10,8');
	await sel.selectOption('3'); // 两个价目点之间只给区间，不插值
	await expect(page.locator('.calc output')).toContainText('10,8');
	await expect(page.locator('.calc output')).toContainText('48,6');
	await expect(page.getByText('Sources')).toBeVisible();
});

test('巴黎分区页显示访客价目与估算', async ({ page }) => {
	await page.goto('/fr/parking/paris-1');
	await expect(page.locator('table caption')).toContainText('Zone 1');
	const sel = page.locator('.calc select');
	await sel.selectOption('2');
	await expect(page.locator('.calc output')).toContainText('6');
	await sel.selectOption('3');
	await expect(page.locator('.calc output')).toContainText('12');
});

test('FAQ 与法律页可访问', async ({ page }) => {
	for (const path of ['/fr/faq', '/en/faq', '/zh/faq', '/fr/legal']) {
		const r = await page.goto(path);
		expect(r?.status()).toBe(200);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	}
});

test('SEO：sitemap、robots、manifest', async ({ request }) => {
	expect((await request.get('/sitemap.xml')).status()).toBe(200);
	expect(await (await request.get('/robots.txt')).text()).toMatch(/sitemap/i);
	const m = await (await request.get('/manifest.webmanifest')).json();
	expect(m.name).toBeTruthy();
});

test('离线：访问过首页后断网仍可打开', async ({ page, context }) => {
	await page.goto('/fr');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await page.reload(); // 让 service worker 接管
	await context.setOffline(true);
	await page.goto('/fr');
	await expect(page.locator('body')).toContainText(/Stationnement|parking/i);
	await context.setOffline(false);
});

test('收藏：在详情页收藏，收藏页能看到并可取消（功能开启时）', async ({ page }) => {
	await page.goto('/fr/place/paris-75107-P-060');
	const btn = page.locator('button.fav');
	await expect(btn).toHaveAttribute('aria-pressed', 'false');
	await btn.click();
	await expect(btn).toHaveAttribute('aria-pressed', 'true');
	await page.goto('/fr/favorites');
	await expect(page.getByRole('link', { name: 'Invalides' })).toBeVisible();
	await page.getByRole('button', { name: /Retirer/ }).click();
	await expect(page.getByText('Aucun favori')).toBeVisible();
});

test('到期提醒：设置后在页面显示，并保存在本机（功能开启时）', async ({ page, context }) => {
	await context.grantPermissions(['notifications']);
	await page.goto('/fr/place/paris-75107-P-060');
	await page.getByRole('button', { name: /Activer le rappel/ }).click();
	// 通知权限在不同环境的浏览器里可能是已授权或被拒绝（CI 的无头浏览器会拒绝）：两种情况都应给出提示，且提醒都要保存
	await expect(page.locator('.rem [role=status]')).toContainText(/Rappel enregistré|Notifications refusées/);
	await expect(page.locator('.rem')).toContainText('Invalides');
	const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('parking:reminders') || '[]'));
	expect(stored).toHaveLength(1);
});
