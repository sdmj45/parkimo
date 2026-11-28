// 把 src/lib/data/places.json 切成 0.1° 网格，输出到 static/places/（构建时生成，不提交）。
// 浏览器只按视野请求用到的格子，完整数据不进入 JS 包。
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { hasDetailPage } from '../src/lib/detailRule.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
// 格子数受 Cloudflare Pages 20000 文件上限约束：从 0.1° 起，格子数超过 MAX_TILES 就把格子边长翻倍
const MAX_TILES = Number(process.env.MAX_TILES || 6000);
const cellKey = (p, c) => `${Math.floor(p.lon / c)}_${Math.floor(p.lat / c)}`;
const places = JSON.parse(readFileSync(join(root, 'src/lib/data/places.json'), 'utf8'));
const out = join(root, 'static/places');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
let CELL = 0.1;
while (new Set(places.map((p) => cellKey(p, CELL))).size > MAX_TILES) CELL = Math.round(CELL * 2 * 1000) / 1000;
const cells = new Map();
for (const p of places) {
	if (!hasDetailPage(p)) p.nd = true; // 无详情页：地图卡片里改为链接到来源
	const k = cellKey(p, CELL);
	(cells.get(k) ?? cells.set(k, []).get(k)).push(p);
}
for (const [k, v] of cells) writeFileSync(join(out, `${k}.json`), JSON.stringify(v));
writeFileSync(join(out, 'index.json'), JSON.stringify({ cell: CELL, count: places.length, cells: [...cells.keys()].sort() }));
console.log(`place tiles: ${places.length} places, ${cells.size} cells (cell ${CELL}°)`);
