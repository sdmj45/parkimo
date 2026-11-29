# 地图图标、聚合与图例

## 可行性结论（街区范围 vs 图标）
- **点状停车场（库、露天、P+R、商场）**：数据本身只有一个坐标，没有边界，不能画成"范围"，所以用带 P 的图标，按类型区分形状。OSM 里一部分露天停车场有多边形轮廓，以后可在高缩放时画出轮廓，当前未做。
- **路边停车**：OSM 里是"某条街的某一侧"（`parking:left/right/both`），可以画成沿街道的线段，从路段起点到终点；"从哪一段到哪一段"的精确起止街口，OSM 往往没有，只能按路段（way）切分。这已在 `Map.svelte` 的 `layer-street-line` 实现（放大后画线，绿免费/橙收费/灰待核实，色板 `STREET_COLOR`）；低缩放仍显示圆点图层。

## 图标规则（`web/src/lib/mapIcons.ts`）
| 种类 kind | 对应 `type` | 形状 |
|---|---|---|
| `garage` | garage | 圆角方块 + P + 下横线（地下/有顶） |
| `surface` | other、municipal 及未知 | 圆形 + P |
| `pr` | park_ride | 圆角长方形 "P+R" |
| `shop` | mall、supermarket | 菱形 + P |
| `street` | street | 白底圆 + 彩色描边的 P |
颜色 = 收费状态（`FEE_COLOR`）：免费绿、有条件免费橙、收费红、待核实灰。`fee` 不合法时按待核实，不猜测。

## 聚合
GeoJSON 数据源开 `cluster: true`（半径 45 px，缩放 ≤12 聚合，13 起单点）。聚合圆为蓝色，里面是数量；点击聚合圆放大到刚好拆开。

## 复用（给路边线段等其他图层）
```ts
import { addParkingIcons, addPlaceLayers, bindClusterZoom, setSelected, feeColorExpr, kindOf, feeOf } from '$lib/mapIcons';
addParkingIcons(map);                       // 注册 kind×fee 图标，load 后一次
map.addSource('x', { type: 'geojson', data, cluster: true, clusterRadius: 45, clusterMaxZoom: 12 });
addPlaceLayers(map, 'x', selectedId);       // 聚合圆、数字、选中光圈、图标层；要素需带 id、kind、fee
bindClusterZoom(map, 'x');
setSelected(map, 'x', id);                  // 更新选中
// 线段：type:'line' 图层，'line-color': feeColorExpr('fee')；线段中点可再放一个 kind='street' 的点图标
```
- 要素属性：`id`、`kind`（`kindOf(type)`）、`fee`（`feeOf(fee)`）。
- 底图样式需带 `glyphs`（聚合数字要用字体），`Map.svelte` 的两种底图已配置。

## 图例
`web/src/lib/components/Legend.svelte`：用同一个 `drawIcon` 绘制，三语（`i18n.ts` 的 `legend`、`legendCluster`、`kind_*`）。新增 kind 时在 `KINDS`、`kindOf`、`drawIcon`、`i18n` 里一并加。
