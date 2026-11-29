# Parking

巴黎及法兰西岛（地图范围覆盖法国本土）停车位地图网站，网页 + PWA，免费，三语（/fr /en /zh）。
SvelteKit（adapter-static）+ MapLibre，部署在 Cloudflare Pages（静态页 + Pages Functions + D1/R2）。

## 现状
- 地图、筛选、"现在是否免费"、停车费计算、详情页、城市页、纠错反馈（Turnstile）、收藏、停车到期提醒（默认开启，无需账号）。
- 登录/评价/照片/记住位置为可选开关（`VITE_FEATURES`），默认关闭。
- SEO：每个城市和地点三语静态页，sitemap、hreflang、ParkingFacility 结构化数据；域名由 `VITE_SITE_URL` 配置。
- 数据：`web/src/lib/data/places.json`（官方开放数据 + OSM），每周工作流更新 OSM、自动去重；构建时切成 0.1° 网格分块，浏览器按视野加载。
- 管理后台 `/admin`（Cloudflare Access 保护，最多 2 位管理员）：审核纠错、评价、照片。

## 目录
- `web/` 前端与 Pages Functions（`web/functions/`）
- `scripts/` 数据脚本（`build_places.py`、`add_osm_places.py`、`dedupe_places.py`、`validate_data.py` 等）
- `data/` 调研数据；`docs/` 文档（见下）

## 开发
```
cd web && npm ci
npm run dev        # 开发
npm test           # 单测（含 Functions 的 D1 端到端）
npm run check      # 类型检查
npm run build      # 构建
npm run e2e        # Playwright
python3 scripts/validate_data.py --report docs/data-quality.md   # 数据校验（错误会使 CI 失败）
python3 scripts/test_dedupe_places.py                            # 去重单测
```

## 文档
- `docs/deploy.md` 部署、环境变量、功能开关、法律页待填项
- `docs/data-sources.md`、`docs/data-quality.md`、`docs/data-size.md` 数据来源、质量、体积预案
- `docs/quality.md` 测试与性能记录；`docs/street-rules.md` 路边规则

数据 © OpenStreetMap contributors（ODbL）及各开放数据发布方，详见网站"法律与数据"页。
