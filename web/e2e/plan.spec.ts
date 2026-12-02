import { test, expect, type Page } from '@playwright/test';

// 规划视图：输入目的地 → 范围圈 + 三组列表 + 选这里；并回归跟随定位、筛选、收藏。
const BAN = { features: [{ geometry: { coordinates: [2.3655, 48.8556] }, properties: { label: 'Place des Vosges 75004 Paris' } }] };

async function mockSearch(page: Page) {
	await page.route('https://api-adresse.data.gouv.fr/**', (r) => r.fulfill({ json: BAN }));
	await page.route('https://photon.komoot.io/**', (r) => r.fulfill({ json: { features: [] } }));
	// 离线沙箱拿不到底图：用最小样式让地图 load 事件触发，这样我们自己的图层（范围圈、街段）才会被添加和渲染
	await page.route('https://tiles.openfreemap.org/**', (r) => r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#f1f5f9' } }] } }));
	await page.route('**/api/route-rank', (r) => r.fulfill({ json: { minutes: null } }));
}
async function searchDest(page: Page) {
	await page.goto('/fr');
	await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
	const input = page.locator('input[type=search]');
	await input.fill('Place des Vosges');
	await input.press('Enter');
}

test('规划视图：三组列表按距离排序，半径可切换，选这里并持久化', async ({ page }) => {
	await mockSearch(page);
	await searchDest(page);
	await expect(page.locator('.seg button.on')).toHaveText('500 m');
	await expect(page.locator('.gh').first()).toBeVisible({ timeout: 20_000 });
	// 每组内按距离升序（取前几项的"xx m"）
	for (const g of await page.locator('.gh').all()) {
		const ul = g.locator('xpath=following-sibling::ul[1]');
		const ds = (await ul.locator('.pick .sub').allTextContents()).map((t) => Number(/· (\d+) m/.exec(t)?.[1]));
		expect(ds.every((d, i) => i === 0 || d >= ds[i - 1]), `升序 ${ds}`).toBe(true);
		expect(Math.max(...ds)).toBeLessThanOrEqual(500);
	}
	const n500 = await page.locator('.res li').count();
	await page.locator('.seg button', { hasText: '1 km' }).click();
	await expect(page.locator('.seg button.on')).toHaveText('1 km');
	expect(await page.locator('.res li').count()).toBeGreaterThanOrEqual(n500);
	await page.locator('.seg button', { hasText: '300 m' }).click();
	expect(await page.locator('.res li').count()).toBeLessThanOrEqual(n500);
	await page.screenshot({ path: 'test-results/plan-list.png' });

	// 选这里 → 出现本次出行车位条，带 Google Maps / Waze 链接；刷新后仍在；可取消
	await page.locator('.seg button', { hasText: '500 m' }).click();
	const first = page.locator('.res li').first();
	await first.locator('.spot').click();
	const bar = page.locator('.spot[role=status]');
	await expect(bar).toBeVisible();
	await expect(bar.locator('a[href*="google.com/maps"]')).toHaveCount(1);
	await expect(bar.locator('a[href*="waze.com"]')).toHaveCount(1);
	await page.reload();
	await expect(page.locator('.spot[role=status]')).toBeVisible();
	await page.locator('.spot[role=status] button').click();
	await expect(page.locator('.spot[role=status]')).toHaveCount(0);
});

test('点列表项在地图高亮并弹出卡片；卡片里也能选这里', async ({ page }) => {
	await mockSearch(page);
	await searchDest(page);
	await expect(page.locator('.res li').first()).toBeVisible({ timeout: 20_000 });
	await page.locator('.res .pick').first().click();
	await expect(page.locator('.card')).toBeVisible();
	await page.locator('.card .pickbtn').click();
	await expect(page.locator('.spot[role=status]')).toBeVisible();
});

test('街段不依赖图层开关：关掉"路边停车"后规划视图仍列出并画出街段', async ({ page }) => {
	await mockSearch(page);
	await page.goto('/fr');
	await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
	const input = page.locator('input[type=search]');
	await input.click(); // 展开抽屉，筛选栏可见
	const chip = page.locator('.chips button', { hasText: 'Stationnement sur rue' });
	await expect(chip).toHaveClass(/on/); // 默认开
	await chip.click();
	await expect(chip).not.toHaveClass(/on/);
	await input.fill('Place des Vosges');
	await input.press('Enter');
	await expect(page.locator('.res li').first()).toBeVisible({ timeout: 20_000 });
	expect(await page.locator('.res li strong', { hasText: 'Voirie' }).count()).toBeGreaterThan(0);
	await page.waitForTimeout(1500);
	await page.screenshot({ path: 'test-results/plan-map.png' });
});

test('回归：跟随定位时选目的地会关闭跟随，再点定位按钮才重新跟随', async ({ browser }) => {
	const ctx = await browser.newContext({ geolocation: { latitude: 48.8738, longitude: 2.295 }, permissions: ['geolocation'] });
	const page = await ctx.newPage();
	await mockSearch(page);
	await page.goto('/fr');
	await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
	const loc = page.locator('.loc');
	await loc.click();
	await expect(loc).toHaveAttribute('aria-pressed', 'true');
	const input = page.locator('input[type=search]');
	await input.fill('Place des Vosges');
	await input.press('Enter');
	await expect(loc).toHaveAttribute('aria-pressed', 'false');
	await expect(page.locator('.gh').first()).toBeVisible({ timeout: 20_000 });
	await page.waitForTimeout(2500); // 定位更新到来后也不会被拉回
	await expect(loc).toHaveAttribute('aria-pressed', 'false');
	await loc.click();
	await expect(loc).toHaveAttribute('aria-pressed', 'true');
	await ctx.close();
});

test('回归：筛选与收藏仍可用', async ({ page }) => {
	await mockSearch(page);
	await searchDest(page);
	await expect(page.locator('.res li').first()).toBeVisible({ timeout: 20_000 });
	const before = await page.locator('.res li').count();
	await page.locator('.filters label', { hasText: /Gratuit maintenant/ }).locator('input').check();
	await expect(page.locator('.res li').first()).toBeVisible();
	expect(await page.locator('.res li').count()).toBeLessThanOrEqual(before);
	expect(await page.locator('.res li .badge').allTextContents()).not.toContain('Payant'); // 只看免费：不应出现收费项
	await page.goto('/fr/favorites');
	await expect(page).toHaveURL(/favorites/);
});

test('手机宽度：规划视图可用（截图留档）', async ({ browser }) => {
	const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
	const page = await ctx.newPage();
	await mockSearch(page);
	await searchDest(page);
	await expect(page.locator('.gh').first()).toBeVisible({ timeout: 20_000 });
	await page.waitForTimeout(1500);
	await page.screenshot({ path: 'test-results/plan-mobile.png' });
	await ctx.close();
});
