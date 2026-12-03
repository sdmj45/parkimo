# 部署到 Cloudflare Pages

## 自动部署（推荐）：`.github/workflows/deploy.yml`
每次合并到 `main`（或在 Actions 页手动运行）自动：创建 Pages 项目 `parking` 和 D1 数据库 `parking`（已存在则跳过）→ 执行 `web/migrations/` 里的迁移 → 构建 → 部署。仓库里没有下面两个 Secret 时，工作流会提示并成功跳过，不报错。

### 一次性准备（手机浏览器即可）
1. **创建 API 令牌**：登录 dash.cloudflare.com → 右上角头像 → My Profile → API Tokens → Create Token → Create Custom Token。最小权限只需两项（都选 Account 级别、你的账户）：
   - Account → **Cloudflare Pages** → Edit
   - Account → **D1** → Edit
   令牌只用来部署，不要加其他权限；创建后复制令牌（只显示一次），不要发到聊天里。
2. **复制账户 ID**：dash.cloudflare.com 首页，账户名旁的菜单里 Copy account ID（或 Workers & Pages 概览页右侧）。
3. **添加到 GitHub**：仓库 sdmj45/parking → Settings → Secrets and variables → Actions → New repository secret，添加：
   - `CLOUDFLARE_API_TOKEN`
   - `CLOUDFLARE_ACCOUNT_ID`
4. 到 Actions → Deploy to Cloudflare Pages → Run workflow 手动跑一次；成功后运行摘要里有 `*.pages.dev` 地址。

### 可选：构建变量（Settings → Secrets and variables → Actions → **Variables** 标签）
`BRAND_NAME`、`SITE_URL`（上线后的真实地址）、`PMTILES_URL`、`TURNSTILE_SITEKEY`、`CONTACT_EMAIL`、`CF_ANALYTICS_TOKEN`；未设置则用代码默认值。

### 可选：运行时 Secret（同一页面 Secrets 标签；设置了才会同步到 Pages，没设置则对应功能保持关闭）
`TURNSTILE_SECRET`、`ACCESS_TEAM_DOMAIN`、`ACCESS_AUD`、`ADMIN_EMAILS`。

### 仍需手动配置（令牌不含这些权限）
- **Turnstile**：Cloudflare → Turnstile 新建站点，Site key 填到变量 `TURNSTILE_SITEKEY`，Secret key 填到 Secret `TURNSTILE_SECRET`，再重新运行部署。
- **Access（管理后台）**：已不再使用，管理后台改为 GitHub 登录，见下文"管理后台"一节。
- **自定义域名**：Pages → Custom domains，域名定下来后再做。

> 首次部署后，Pages 项目的 D1 绑定（`DB`）由工作流通过运行时生成的 `wrangler.toml` 随部署一起提交，无需在控制台手动绑定。

## 手动部署（备选）
1. Cloudflare 控制台 → Workers & Pages → Create → Pages → Connect to Git，选 `sdmj45/parking`。
2. 构建设置：Root directory `web`；Build command `npm run build`；Output directory `build`；环境变量 `NODE_VERSION=22`。
3. 可选环境变量：`VITE_BRAND_NAME`（主品牌，默认为空；设置后站名显示为“<品牌> Stationnement / Parking / 停车”，未设置则只显示 Stationnement / Parking / 停车）、`VITE_PMTILES_URL`（可选：自托管 Protomaps PMTiles；不设置则用 OpenFreeMap 的 Liberty 底图，免费、无需密钥）、`VITE_BASEMAP_STYLE_URL`（可选：换 OpenFreeMap 其他风格，如 `https://tiles.openfreemap.org/styles/bright` 或 `positron`）。
4. 首次部署后得到 `*.pages.dev` 子域名；总域名确定后在 Pages → Custom domains 绑定子域名，无需改代码。
5. 数据更新：运行 `python3 -I scripts/build_places.py`、`python3 -I scripts/add_idf_places.py` 后提交 `web/src/lib/data/places.json`。

## 纠错反馈（Pages Function + D1 + Turnstile）
1. 创建 D1 数据库：`npx wrangler d1 create parking`，执行 `npx wrangler d1 execute parking --remote --file web/migrations/0001_feedback.sql`。
2. Pages 项目 → Settings → Bindings：添加 D1 绑定，变量名 `DB`。
3. Cloudflare → Turnstile 新建站点，得到 Site key 和 Secret key。
4. Pages 环境变量：`VITE_TURNSTILE_SITEKEY` = Site key（构建时）；`TURNSTILE_SECRET` = Secret key（Secret，运行时）。
5. 未配置时，详情页只显示"即将上线"，API 返回 503，不会接收未验证内容。

## 按目的地找停车场（BAN 地址搜索 + 可选"不绕路"排序）
- 地址提示用法国政府 BAN（api-adresse.data.gouv.fr），免费、无需密钥，无需配置。搜到地址后列出 1 km 内的停车场，按步行距离排序，可筛"现在免费 / 现在开放"，每项带导航按钮。
- 搜索框三路合并：已加载的停车场名称、地点/商户（Photon，photon.komoot.io，基于 OSM，免费、无需密钥，支持拼写容错，限法国，输入防抖 250 ms；浏览器自动带 Referer）、地址（BAN）。最近 8 次选择存在浏览器 localStorage（`recentSearches`），可单条删除或全部清空。
- **"不绕路"排序（可选）**：以用户当前位置为起点，按"开车时间 + 步行时间"最短排序，由 `/api/route-rank` 调用 OpenRouteService matrix（一次请求算完所有候选）。
  1. 到 <https://openrouteservice.org/dev/#/signup> 注册，Dashboard → Request a token（类型 Free），复制密钥。
  2. GitHub 仓库 Settings → Secrets → Actions 新建 Secret `ORS_API_KEY`，重新运行部署（工作流会同步到 Pages）。
  3. 可选：Pages 环境变量 `ORS_DAILY_LIMIT`（默认 500，按你 ORS 面板上 matrix 的每日额度填；用到 90% 即提前切换）；可选绑定 KV 命名空间 `ORS_KV` 让计数全局准确（不绑定则用 Cache API，按数据中心各自计数，偏保守）。
- **静默降级**：没配密钥、用户没给定位权限、额度接近用完（或 ORS 返回 429）、超时（4 秒）、任何报错，都自动退回按距离排序，界面没有任何提示或错误。同一批坐标 10 分钟内命中缓存，不重复扣额度。
- 注意：ORS 免费额度以其面板为准（directions 约 2000 次/天，matrix 约 500 次/天）；本功能只用 matrix。

## OSM 每周更新
`.github/workflows/update-osm.yml` 每周一下载 Geofabrik 的法兰西岛数据并开 PR。首次使用需在仓库 Settings → Actions → General 勾选 "Allow GitHub Actions to create and approve pull requests"，可先手动运行（workflow_dispatch）验证。

运行时间优化：法国本土 PBF（约 4–5 GB）缓存在 Actions cache（key `france-pbf-*`）。有缓存时只用 `pyosmium-up-to-date` 下载 Geofabrik 的每日增量（几分钟）；没有缓存（首次，或 7 天未使用被清除）或增量失败时自动完整下载（约 1 小时，Geofabrik 限速）。为避免缓存 7 天未使用被清除，工作流每天 03:00 UTC 跑一次：周一完整更新并开 PR，其余日子只刷新缓存（几分钟，不开 PR）。

## 站点地址与联系邮箱（SEO / 法律页）
- 构建环境变量 `VITE_SITE_URL`：站点绝对地址（canonical、hreflang、sitemap 使用），上线后改成真实域名，默认 `https://parking.pages.dev`（占位）。
- `VITE_CONTACT_EMAIL`：法律页显示的联系邮箱，未设置则不显示。
- sitemap：`/sitemap.xml`，robots：`/robots.txt`（构建时生成）。

## 管理后台（/admin，最多 2 位管理员；GitHub 登录，同 WC Near）
1. GitHub → Settings → Developer settings → OAuth Apps → New：Homepage 填站点地址，Callback 填 `https://<站点域名>/api/admin/callback`（与访客登录的 OAuth App 分开建）。
2. GitHub 仓库 Secrets 填：`ADMIN_GITHUB_CLIENT_ID`、`ADMIN_GITHUB_CLIENT_SECRET`、`SESSION_SECRET`（`openssl rand -base64 48`）、`ADMIN_GITHUB_IDS`（`<GitHub 数字id>:admin-1`，逗号分隔，最多 2 个；数字 id 用 `curl -s https://api.github.com/users/<login>`，并确认账号已开 2FA）。重新运行部署工作流同步到 Pages。
3. 访问 `/admin`：未登录会跳转 `/api/admin/login` → GitHub 授权 → 回到 `/admin`；会话 12 小时（HMAC 自签 Cookie），每次请求重查白名单，移出名单即失效；轮换 `SESSION_SECRET` 可让所有人登出。
4. 任一项缺失或 `ADMIN_GITHUB_IDS` 格式有误，所有 `/api/admin/*` 返回 503；写操作还要求同源 Origin。
5. 路段管理：地图与前台同一套路边停车图层（≥14 级显示，绿免费/橙收费/灰待核实）；点路段可标收费/免费/待核实/撤销，写入私有库 `street_feature_overrides`（按要素 id），构建时由 `pipeline/export_layers.py` 叠加，保存只入库、不自动部署：页面顶部 sticky 的「发布」按钮显示未发布修改条数，点击才触发部署（`POST /api/admin/publish`，需 Secret `DISPATCH_TOKEN` + 变量 `DISPATCH_REPO`；令牌为仅限本仓库的细粒度个人令牌，Contents 与 Actions 设为 Read and write）。
- 路段反馈：前台点路段后可「报告」（说明可不填，选收费/免费即可），请求带路段坐标（`feedback.lat/lon`，迁移 0005）。后台反馈卡片有「在地图上定位该路段」按钮（高亮并选中该路段）。管理员「采纳」直接写入 `street_feature_overrides` 并计入「发布」条数；≥3 个不同用户（按 IP 哈希去重）一致、无冲突且管理员未处理时自动采纳（作者 `auto`），自动采纳后会自动触发一次部署（10 分钟内最多一次，`admin_state.auto_deploy_at` 节流；被节流的修改仍计入待发布，由下次自动部署或手动「发布」带上；未配置 DISPATCH_TOKEN 则不部署）。管理员手动采纳仍需点「发布」。
6. 后台只改反馈状态（new/accepted/rejected）；采纳后的数据改动仍由人工写入 CSV/places.json。

## Cloudflare Web Analytics（可选）
Cloudflare → Web Analytics 新建站点，把 token 设为构建变量 `VITE_CF_ANALYTICS_TOKEN`；不设置则不加载任何统计脚本。法律页已说明"如启用，仅用无 Cookie 的聚合统计"。

### 错误监控
不引入第三方 SDK。服务端（Pages Functions）错误在 Cloudflare 控制台 → Pages 项目 → Functions → Real-time logs 查看；前端暂无错误上报（需要时再加，默认关闭）。

## 底图与卫星图
- 默认底图：OpenFreeMap Liberty（基于 OpenStreetMap，免费、无密钥、无流量限制，署名由地图右下角自动显示）。
- 卫星图：地图左下角按钮切换，来源 Esri World Imagery（免费，需署名，地图署名栏和法律页已标注；仅用于展示，不要批量下载瓦片）。卫星图盖在底图上，底图的街道名称在卫星模式下不显示。
- 在线服务不可用时（OpenFreeMap/Esri 宕机），地图底图空白但停车点仍可用；需要自托管时设 `VITE_PMTILES_URL`。

## 导航与街景
- 详情卡片和详情页有"导航"按钮：iPhone/iPad/Mac 默认 Apple 地图，其余默认 Google 地图，另外两个应用并列显示；还有"街景"按钮（跳转 Google 街景页面）。都只是跳转链接，不需要密钥。
- 详情页嵌入 Mapillary 街景照片（可选，默认关闭）：到 https://www.mapillary.com/developer 注册应用，拿到免费的 Client Token（公开值），设为 GitHub Actions 仓库变量 `MAPILLARY_TOKEN`（构建变量 `VITE_MAPILLARY_TOKEN`）。附近 35 米内没有照片时不显示；照片为 CC BY-SA，页面已标注来源。

## Google Search Console
部署后用"网址前缀"验证站点，提交 `https://<站点>/sitemap.xml`。若选 HTML 标签验证，把 meta 标签加到 `Seo.svelte`；若用 DNS 验证则无需改代码。


## 纠错批准后自动开 PR（可选）
管理员在 /admin 采纳反馈时，可填一个白名单补丁（hours、fee、rateNote、spaces、address、freeRule、notes、operator、add_source）。后端通过 GitHub repository_dispatch 触发 `.github/workflows/apply-correction.yml`，工作流改 `places.json`、写 `data/corrections/<id>.json`，并开一个草稿 PR，必须人工审核后合并。

需要在 GitHub 仓库的 Actions 设置里配置：
- Secret `DISPATCH_TOKEN`：细粒度令牌，仅限本仓库，权限 Contents 读写（用于触发工作流；部署时写入 Pages 的 `GITHUB_TOKEN`）。
- Variable `DISPATCH_REPO`（可选）：默认就是本仓库（`github.repository`），部署时写入 Pages 的 `GITHUB_REPO`；只有要触发别的仓库时才需要设。
未配置时只更新状态，不开 PR。注意：工作流用默认令牌开的 PR 不会自动跑 CI，合并前请手动触发一次。


## 命名与域名约定
- 网站界面名 = 主品牌 + 用途：设置 GitHub Actions 仓库变量 `BRAND_NAME`（或 Cloudflare 构建变量 `VITE_BRAND_NAME`）即可，例如 `Ouvo` → “Ouvo Stationnement / Ouvo Parking / Ouvo 停车”。改一处全站生效（页头、title、OG 站名、manifest、数据署名、llms.txt）。
- 子域名用 `parking.<主域名>`，其他网站同理（如 `wc.<主域名>`）。主域名确定后设置 `VITE_SITE_URL=https://parking.<主域名>`。
- 仓库名、Pages 项目名、D1 库名仍是 parking（内部标识，不改）。

## 功能开关（默认开启 favorites、reminders）
未设置 `FEATURES` 时默认开启 `favorites,reminders`（都不需要账号）。设置仓库变量 `FEATURES`（构建变量 `VITE_FEATURES`）会覆盖默认值，逗号分隔，例如 `favorites,remember`；全部关闭填 `none`：
- `favorites`：收藏（存在本机浏览器，不需要登录；导航出现"我的收藏"，详情页和地图卡片出现收藏按钮）。
- `remember`：记住地图上次停留的位置（本机）。
- `reminders`、`reviews`、`photos`：见下文各节（服务端部分另需 Pages 环境变量 `FEATURES`，同样逗号分隔）。
功能关闭时界面上完全看不到入口，服务端接口一律返回 404。

### 停车到期提醒（`reminders`）
用浏览器本地通知，不需要服务器配置。局限：没有推送服务器，只有网页或 PWA 开着（含后台标签页）时才会准点提醒；重新打开时会补发已过点的提醒。需要真机确认：iOS 要先"添加到主屏幕"才支持网页通知。以后如需关屏后也准时提醒，要加 Web Push 服务（VAPID 密钥 + Cloudflare Worker 定时），目前未做。

### 登录和评价（`reviews`）
需要你在网页上配置（我没法代做）：
1. **GitHub OAuth 应用**（可选）：GitHub → Settings → Developer settings → OAuth Apps → New。Authorization callback URL 填 `https://<你的域名>/api/auth/callback`。拿到 Client ID 和 Client Secret。
2. **Google OAuth 客户端**（可选）：Google Cloud Console → APIs & Services → Credentials → OAuth client ID（Web）。Authorized redirect URI 填同一个回调地址；同意屏幕只需要 `openid profile`。
3. **GitHub 仓库 → Settings → Secrets and variables → Actions**：
   - Secrets：`OAUTH_GITHUB_CLIENT_ID`、`OAUTH_GITHUB_CLIENT_SECRET`、`GOOGLE_CLIENT_ID`、`GOOGLE_CLIENT_SECRET`（只配一个服务商也行，没配的不会显示按钮；Actions 的 secret 名不能以 `GITHUB_` 开头，所以带了 `OAUTH_` 前缀，部署时会自动换成运行时需要的名字）。
   - Variables：`FEATURES=reviews`（照片功能再加 `photos`，如 `reviews,photos`）、`SITE_URL=https://<你的域名>`（回调地址用它拼接）。部署工作流会把 `FEATURES`、`SITE_URL` 写进 Pages 运行时变量。
4. 构建变量（GitHub 仓库变量 `FEATURES`）里也加上 `reviews`，否则页面上不显示评价区。
5. 数据库：`web/migrations/0002_reviews.sql` 只新增 users / sessions / reviews 三张表，下一次部署时由 `wrangler d1 migrations apply` 自动执行，不动现有表。
6. 审核：评价提交后是"待审核"，在 `/admin` 页面底部"评价审核"通过后才公开显示。管理员鉴权沿用 Cloudflare Access。

设计说明：不保存邮箱，只存服务商用户 id 和显示名（GitHub 用户名或 Google 名字的第一个词）；会话令牌库里只存 SHA-256；Cookie 为 HttpOnly + Secure + SameSite=Lax；写操作要求同源 Origin；每人每天最多 10 条；每人每个地点一条（再次提交会覆盖并重新审核）；登录后只会回到本站详情页。关闭 `FEATURES` 里的 `reviews` 后所有相关接口返回 404。


### 照片上传（`photos`）
依赖上面的登录配置（OAuth 应用、`OAUTH_*`/`GOOGLE_*` secrets、`SITE_URL`）。额外需要：
1. Actions 变量 `FEATURES` 里加上 `photos`（例如 `reviews,photos`）。
2. **Cloudflare API 令牌加上 R2 权限**（`Workers R2 Storage: Edit`），并在账户里开通 R2（免费额度够用，但首次需要在控制台点一下启用）。部署工作流会自动创建 R2 桶 `parking-photos` 并绑定为 `PHOTOS`；创建失败会在日志里提示，不会中断部署。
3. 数据库：`web/migrations/0003_photos.sql` 只新增 `photos` 表，部署时自动执行。
4. 审核：上传后是"待审核"，在 `/admin` 页面底部"照片审核"里预览并通过后才公开；拒绝会同时删除 R2 里的文件（不可恢复）。

限制与安全：每张 ≤3 MB；只收 JPEG/PNG/WebP，按文件头判断而不是客户端声明的类型；每人每天最多 5 张；每个地点最多展示 8 张；对外只提供已通过的图片，响应带 `nosniff` 和 `default-src 'none'`。隐私：浏览器上传前用 canvas 重新编码，去掉 EXIF（含 GPS）并把长边缩到 2048 px；服务端再检查一遍，带 EXIF/XMP/IPTC 的文件直接拒绝（422）。没有服务端缩图（Workers 里没有图像库）。

## 法律页需要你填写的内容（`web/src/lib/legal.ts`，三语草稿已写好）
上线前搜索 `[` / `【` 占位符并补全：
- 运营方身份（法语 "Éditeur"，按法国法律，非商业个人站也需提供姓名/地址或托管方代持信息）。
- 出版负责人姓名（"Directeur de la publication"）。
- 适用法律后的"消费者调解员 / 管辖法院"（如需要）。
- 联系邮箱：设置 `CONTACT_EMAIL`，法律页自动显示；删除账号/内容的请求也走这个邮箱。
- 草稿涵盖：运营方、RGPD、数据许可、托管方（Cloudflare）、账号/评价/照片、本地存储与 Cookie、使用条款（CGU）、免责声明。草稿不是法律意见，正式上线前建议人工审阅。


## 后台：路段管理与反馈自动确认
- **路段管理**（/admin → "路段管理"）：读写私有库 `parking-rules`（Pages 绑定 `RULES`，部署时自动绑定，库必须已存在）。可确认收费/免费、标待核实（隐藏）、标"无停车位"（隐藏）、改来源链接、撤销。修改写入 `segment_overrides` 覆盖层，**不改流水线原始行**，流水线重跑不会冲掉；撤销即删除覆盖行。
- **停车场覆盖**（/admin → "停车场覆盖"）：公开库 `place_overrides`（fee / spaces）。管理员可手工设置、撤销（含撤销自动采纳）。
- **自动确认**：用户提交反馈时可附一个结构化建议（收费情况）。同一地点同一字段，≥3 名**独立提交者**（IP 加盐哈希去重）一致、且没有冲突值，则自动采纳，写入 `place_overrides`（source=auto）并记审计。有冲突或不足 3 票留在人工队列。构建时 `pipeline/export_places.py` 叠加到 places.json（构建产物，不提交）；**confidence=high 的数据不被自动结果覆盖**，只接受管理员设置。
- **生效方式**：写操作立即入库但不自动部署；在 /admin 顶部点「发布」才发 `repository_dispatch: data-changed` 触发 `deploy.yml`（需要已配置的 `DISPATCH_TOKEN`）。
- 所有后台写操作记入 `admin_audit`（管理员邮箱来自 Access JWT）。
