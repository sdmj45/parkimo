// 仅服务端/构建期使用：完整地点库不进入浏览器包；浏览器按视野加载 static/places/ 分块
import data from '../data/places.json';
import { BBOX } from '../config';
import type { Place } from '../places';
import { hasDetailPage } from '../detailRule.mjs';

export const places = (data as Place[]).filter(
	(p) => p.lat >= BBOX.south && p.lat <= BBOX.north && p.lon >= BBOX.west && p.lon <= BBOX.east
);
/** 有独立详情页/城市页的地点（规则见 detailRule.mjs）；其余只在地图卡片显示 */
export const detailPlaces = places.filter(hasDetailPage);
