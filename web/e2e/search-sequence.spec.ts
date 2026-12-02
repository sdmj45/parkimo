import { test, expect, type Page } from '@playwright/test';

// 连续搜索多个地址的取景与标记（来自真实 bug：第二次搜索后地图没有定位到新地址）。
// 地图容器上的 data-dest / data-camera / data-plan 由地图组件写入，专供测试读取。
const PTS: Record<string, [number, number]> = { vosges: [2.3655, 48.8556], antony: [2.2986, 48.7536], station: [2.2926, 48.757], louvre: [2.3376, 48.8606] };
const kindOf = (q: string) => (/velpeau/i.test(q) ? 'antony' : /station/i.test(q) ? 'station' : /rivoli/i.test(q) ? 'louvre' : 'vosges');

async function setup(page: Page, opts: { styleDelayMs?: number } = {}) {
	await page.route('https://api-adresse.data.gouv.fr/**', (r) => { const q = new URL(r.request().url()).searchParams.get('q') ?? ''; r.fulfill({ json: { features: [{ geometry: { coordinates: PTS[kindOf(q)] }, properties: { label: q } }] } }); });
	await page.route('https://photon.komoot.io/**', (r) => r.fulfill({ json: { features: [] } }));
	await page.route('https://tiles.openfreemap.org/**', async (r) => { if (opts.styleDelayMs) await new Promise((x) => setTimeout(x, opts.styleDelayMs)); await r.fulfill({ json: { version: 8, sources: {}, layers: [{ id: 'bg', type: 'background', paint: { 'background-color': '#f1f5f9' } }] } }); });
	await page.route('**/api/route-rank', (r) => r.fulfill({ json: { minutes: null } }));
}
const input = (page: Page) => page.locator('input[type=search]');
async function search(page: Page, q: string) { await input(page).fill(q); await input(page).press('Enter'); }

const dist = (a: [number, number], b: [number, number]) => { const r = Math.PI / 180, dl = (b[1] - a[1]) * r, dp = (b[0] - a[0]) * r; return 2 * 6371000 * Math.asin(Math.sqrt(Math.sin(dp / 2) ** 2 + Math.cos(a[0] * r) * Math.cos(b[0] * r) * Math.sin(dl / 2) ** 2)); };
/** 等地图停下后，断言：目的地标记只有一个且在目的地；镜头在目的地附近且缩放合适；范围圈数据已写入 */
async function expectFramed(page: Page, key: string, radius = 500) {
	const [lng, lat] = PTS[key];
	const map = page.locator('.map');
	await expect(map).toHaveAttribute('data-dest', `${lat.toFixed(5)},${lng.toFixed(5)}`, { timeout: 20_000 });
	await expect(map).toHaveAttribute('data-plan', String(radius), { timeout: 20_000 });
	await expect(page.locator('.maplibregl-marker')).toHaveCount(1);
	await expect.poll(async () => {
		const [z, cx, cy] = ((await map.getAttribute('data-camera')) ?? '0|0|0').split('|').map(Number);
		return z >= (radius >= 1000 ? 13 : 14) && z <= 17.5 && dist([cy, cx], [lat, lng]) < radius * 1.6;
	}, { timeout: 15_000, message: `镜头应取景在 ${key} 的 ${radius} m 范围圈` }).toBe(true);
}
const phone = { viewport: { width: 400, height: 889 } };

test('连续搜索三个不同地址：每次都定位到新地址', async ({ browser }) => {
	const page = await (await browser.newContext(phone)).newPage();
	await setup(page);
	await page.goto('/fr');
	await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
	for (const [q, k] of [['Rue de la Station', 'station'], ['66 Rue Velpeau', 'antony'], ['10 Rue de Rivoli', 'louvre'], ['Place des Vosges', 'vosges']] as const) {
		await search(page, q);
		await expectFramed(page, k);
		await expect(page.locator('.res li, .sub').first()).toBeVisible();
	}
});

test('点 × 清空后再搜：清空移除标记，重搜重新定位', async ({ browser }) => {
	const page = await (await browser.newContext(phone)).newPage();
	await setup(page);
	await page.goto('/fr');
	await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
	await search(page, 'Rue de la Station');
	await expectFramed(page, 'station');
	await page.locator('form button.x').click();
	await expect(page.locator('.maplibregl-marker')).toHaveCount(0);
	await expect(page.locator('.map')).toHaveAttribute('data-plan', '');
	await search(page, '66 Rue Velpeau');
	await expectFramed(page, 'antony');
	// 清空后搜同一个地址也要重新定位
	await page.locator('form button.x').click();
	await search(page, '66 Rue Velpeau');
	await expectFramed(page, 'antony');
});

test('切换半径后再搜另一个地址：半径保持，取景按新半径', async ({ browser }) => {
	const page = await (await browser.newContext(phone)).newPage();
	await setup(page);
	await page.goto('/fr');
	await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
	await search(page, 'Rue de la Station');
	await expectFramed(page, 'station');
	await page.locator('.seg button', { hasText: '1 km' }).click();
	await expectFramed(page, 'station', 1000);
	await search(page, '66 Rue Velpeau');
	await expectFramed(page, 'antony', 1000);
	await page.locator('.seg button', { hasText: '300 m' }).click();
	await expectFramed(page, 'antony', 300);
	await search(page, '10 Rue de Rivoli');
	await expectFramed(page, 'louvre', 300);
});

test('地图样式还没加载完就搜索：加载完成后范围圈和取景仍然正确', async ({ browser }) => {
	const page = await (await browser.newContext(phone)).newPage();
	await setup(page, { styleDelayMs: 3000 });
	await page.goto('/fr');
	await expect(input(page)).toBeVisible();
	await search(page, 'Rue de la Station');
	await expectFramed(page, 'station');
	await search(page, '66 Rue Velpeau');
	await expectFramed(page, 'antony');
});

test('软键盘弹出又收起（视口高度变化）：第二次搜索后仍取景正确', async ({ browser }) => {
	const page = await (await browser.newContext(phone)).newPage();
	await setup(page);
	await page.goto('/fr');
	await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
	await search(page, 'Rue de la Station');
	await expectFramed(page, 'station');
	await input(page).focus();
	await page.setViewportSize({ width: 400, height: 520 }); // 键盘弹出
	await input(page).fill('66 Rue Velpeau');
	await input(page).press('Enter');
	await page.setViewportSize({ width: 400, height: 889 }); // 键盘收起
	await expectFramed(page, 'antony');
});

test('手动拖动地图后再搜：重新取景到新地址', async ({ browser }) => {
	const page = await (await browser.newContext(phone)).newPage();
	await setup(page);
	await page.goto('/fr');
	await expect(page.locator('.maplibregl-canvas')).toBeVisible({ timeout: 20_000 });
	await search(page, 'Rue de la Station');
	await expectFramed(page, 'station');
	await page.mouse.move(200, 250); await page.mouse.down(); await page.mouse.move(120, 300, { steps: 8 }); await page.mouse.up();
	await search(page, '10 Rue de Rivoli');
	await expectFramed(page, 'louvre');
});
