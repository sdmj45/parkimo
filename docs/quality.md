# 测试与性能记录

- 单元/集成：`cd web && npm test`（规则引擎、营业时间解析、费用估算、三语键一致、管理员鉴权、纠错闭环 Miniflare 端到端）。
- 端到端（Playwright）：`cd web && npm run e2e`；本环境用 `PW_CHROMIUM=/opt/pw-browsers/chromium npm run e2e`。CI 里 `e2e` 任务会装浏览器后运行。覆盖：三语首页、地图渲染、详情页费用估算、巴黎分区页、FAQ/法律页、sitemap/robots/manifest、离线打开。
- 数据校验：`python3 scripts/validate_data.py`，见 docs/data-quality.md。

## Lighthouse（2026-11-28，本地 preview，首页 /fr，模拟移动端）
优化前：性能 80、无障碍 91、最佳实践 96、SEO 100（LCP 3.3 s、TBT 290 ms）。
优化后（地图 JS 在页面 load 后空闲时才加载；语言切换链接加大触控目标）：性能 92–94、无障碍 96，LCP 1.8 s、TBT 240–320 ms。
- 控制台报错只有 OSM 瓦片被沙箱网络拒绝（ERR_TUNNEL_CONNECTION_FAILED），线上不会出现。
- 地图已改为延后动态加载（首屏先出页头和筛选条）；真机弱网下需复测。
- 无障碍剩余：maplibre 自带的署名链接"链接在文本块中无下划线"，属于第三方控件。

## PWA 离线
service worker 改为：安装时只预缓存应用外壳（首页三语、FAQ、法律页、哈希资源、manifest、图标），其余页面和数据（停车场详情、街区页、places/layers 切片）访问后按需缓存（上限 400 条）；页面网络优先，离线时回退缓存或对应语言首页。之前会一次预缓存约 4300 个文件（41 MB），已避免。
离线时地图底图需要联网（PMTiles 在远端），已访问过的区域依赖浏览器缓存。

## Lighthouse（2026-11-29，本地 `vite preview`，Lighthouse 12，桌面默认配置）
| 页面 | 无障碍 | SEO |
|---|---|---|
| /fr/ | 96 | 100（性能 72，最佳实践 96） |
| /zh/ | 96 | 100 |
| /en/legal、/fr/faq、/fr/data、/fr/parking/acheres | 100 | 100 |
| /fr/place/belle-epine | 95 | 100 |
| /fr/favorites | 100 | 54（有意 `noindex`，不需要 SEO） |
均 ≥ 90，未做修改。未达标的细项：首页"链接仅靠颜色区分"、详情页点击目标偏小（均为可选项）；性能 72 主要受地图脚本影响，目前不做。


### 首页性能（2026-11-29）
- 地图本来就延后加载。本次：maplibre 样式表改为随地图加载（不再阻塞首屏），页面自身样式内联（`inlineStyleThreshold`）。本地无压缩服务下 FCP/LCP 2.0 s → 1.4–1.7 s，性能分 82 → 83–85（两次测量，有 ±2 波动）。
- 未达 90：剩余瓶颈是 maplibre 脚本执行（约 300 KB，TBT 约 600 ms；无头 Chrome 软件渲染下被放大）。再往上只能在用户操作后才加载地图，会牺牲首屏体验，未做。线上有 Brotli 压缩，实际体积更小；上线后建议用 PageSpeed Insights 复测。
