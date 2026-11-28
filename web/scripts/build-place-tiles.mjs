// 把 src/lib/data/places.json 切成 0.1° 网格，输出到 static/places/（构建时生成，不提交）。
// 浏览器只按视野请求用到的格子，完整数据不进入 JS 包。
import { readFileSync, writeFileSync, mkdirSync, rmSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { hasDetailPage } from '../src/lib/detailRule.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const CELL = 0.1;
const places = JSON.parse(readFileSync(join(root, 'src/lib/data/places.json'), 'utf8'));
const out = join(root, 'static/places');
rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
const cells = new Map();
for (const p of places) {
	if (!hasDetailPage(p)) p.nd = true; // 无详情页：地图卡片里改为链接到来源
	const k = `${Math.floor(p.lon / CELL)}_${Math.floor(p.lat / CELL)}`;
	(cells.get(k) ?? cells.set(k, []).get(k)).push(p);
}
for (const [k, v] of cells) writeFileSync(join(out, `${k}.json`), JSON.stringify(v));
writeFileSync(join(out, 'index.json'), JSON.stringify({ cell: CELL, count: places.length, cells: [...cells.keys()].sort() }));
console.log(`place tiles: ${places.length} places, ${cells.size} cells`);
