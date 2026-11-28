# 部署到 Cloudflare Pages（需要用户的 Cloudflare 账号）

1. Cloudflare 控制台 → Workers & Pages → Create → Pages → Connect to Git，选 `sdmj45/parkimo`。
2. 构建设置：Root directory `web`；Build command `npm run build`；Output directory `build`；环境变量 `NODE_VERSION=22`。
3. 可选环境变量：`VITE_SITE_NAME`（站名，默认 Parkimo）、`VITE_PMTILES_URL`（Protomaps PMTiles 地址，上线前必须配置，否则用 OSM 开发瓦片）。
4. 首次部署后得到 `*.pages.dev` 子域名；总域名确定后在 Pages → Custom domains 绑定子域名，无需改代码。
5. 数据更新：运行 `python3 -I scripts/build_places.py`、`python3 -I scripts/add_idf_places.py` 后提交 `web/src/lib/data/places.json`。

## 纠错反馈（Pages Function + D1 + Turnstile）
1. 创建 D1 数据库：`npx wrangler d1 create parkimo`，执行 `npx wrangler d1 execute parkimo --remote --file web/db/schema.sql`。
2. Pages 项目 → Settings → Bindings：添加 D1 绑定，变量名 `DB`。
3. Cloudflare → Turnstile 新建站点，得到 Site key 和 Secret key。
4. Pages 环境变量：`VITE_TURNSTILE_SITEKEY` = Site key（构建时）；`TURNSTILE_SECRET` = Secret key（Secret，运行时）。
5. 未配置时，详情页只显示"即将上线"，API 返回 503，不会接收未验证内容。

## OSM 每周更新
`.github/workflows/update-osm.yml` 每周一下载 Geofabrik 的法兰西岛数据并开 PR。首次使用需在仓库 Settings → Actions → General 勾选 "Allow GitHub Actions to create and approve pull requests"，可先手动运行（workflow_dispatch）验证。

## 站点地址与联系邮箱（SEO / 法律页）
- 构建环境变量 `VITE_SITE_URL`：站点绝对地址（canonical、hreflang、sitemap 使用），上线后改成真实域名，默认 `https://parkimo.pages.dev`（占位）。
- `VITE_CONTACT_EMAIL`：法律页显示的联系邮箱，未设置则不显示。
- sitemap：`/sitemap.xml`，robots：`/robots.txt`（构建时生成）。

## 管理后台（/admin，最多 2 位管理员）
1. Cloudflare Zero Trust → Access → Applications → 新建 Self-hosted 应用，保护路径 `/admin*` 和 `/api/admin/*`；策略只允许两位管理员邮箱。
2. 记下应用的 **AUD tag** 与 Team domain（`xxx.cloudflareaccess.com`）。
3. Pages 项目环境变量：`ACCESS_TEAM_DOMAIN`、`ACCESS_AUD`、`ADMIN_EMAILS`（逗号分隔，最多取前 2 个）。
4. 函数会校验 Access 签发的 JWT（签名、aud、iss、过期、邮箱）；任一变量缺失一律 503。
5. 后台只改反馈状态（new/accepted/rejected）；采纳后的数据改动仍由人工写入 CSV/places.json。

## Cloudflare Web Analytics（可选）
Cloudflare → Web Analytics 新建站点，把 token 设为构建变量 `VITE_CF_ANALYTICS_TOKEN`；不设置则不加载任何统计脚本。法律页已说明"如启用，仅用无 Cookie 的聚合统计"。

## Google Search Console
部署后用"网址前缀"验证站点，提交 `https://<站点>/sitemap.xml`。若选 HTML 标签验证，把 meta 标签加到 `Seo.svelte`；若用 DNS 验证则无需改代码。
