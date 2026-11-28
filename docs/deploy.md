# 部署到 Cloudflare Pages（需要用户的 Cloudflare 账号）

1. Cloudflare 控制台 → Workers & Pages → Create → Pages → Connect to Git，选 `sdmj45/parkimo`。
2. 构建设置：Root directory `web`；Build command `npm run build`；Output directory `build`；环境变量 `NODE_VERSION=22`。
3. 可选环境变量：`VITE_SITE_NAME`（站名，默认 Parkimo）、`VITE_PMTILES_URL`（Protomaps PMTiles 地址，上线前必须配置，否则用 OSM 开发瓦片）。
4. 首次部署后得到 `*.pages.dev` 子域名；总域名确定后在 Pages → Custom domains 绑定子域名，无需改代码。
5. 数据更新：运行 `python3 -I scripts/build_places.py`、`python3 -I scripts/add_idf_places.py` 后提交 `web/src/lib/data/places.json`。
