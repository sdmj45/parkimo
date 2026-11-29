# 数据源目录与操作手册（2026-11-28 实测后整理）

目的：下次做网站时不用重新摸索。数量统计见 `data-source-test-report.md`，本文件记录**怎么取**和**踩过的坑**。

## 1. 已验证可用的数据源

| 数据源 | 取法 | 备注 |
|---|---|---|
| 巴黎路边车位 | `https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/stationnement-voie-publique-emplacements/{records,exports/json}`；用 `where=within_distance(geo_point_2d,geom'POINT(lon lat)',3km)` 过滤 | 字段 `regpri`(类型)、`placal`(车位数)、`zoneres`(居民区)；`datereleve` 有 1970 无效值；时段字段仅 1–2% 有值 |
| 巴黎价格分区 | 同上，数据集 `stationnement-sur-voie-publique-zones-tarifaires` | 仅 2 个区，价格按区 |
| 巴黎居民区/禁停 | `…secteurs-residentiels`、`…stationnement-interdit` | 禁停约 96 万条，需按位置过滤 |
| 巴黎停车场 | `stationnement-en-ouvrage`（125 个） | 部分只有月租，无散客价 |
| 巴黎 Belib 充电桩 | `belib-points-de-recharge-pour-vehicules-electriques-donnees-statiques` / `…disponibilite-temps-reel` | 实时数据可用 |
| 国家停车场库 BNLS | `https://transport.data.gouv.fr/resources/78899/download`（CSV，分号分隔，UTF-8） | 全国仅 826 条，Val-de-Marne 3 条；Gentilly 的 INSEE 误写 75112 |
| Saemes | `https://www.data.gouv.fr/api/1/datasets/r/59044c4a-54fb-4617-b752-532303180d25`（latin-1） | 64 条 |
| Indigo | `https://www.data.gouv.fr/api/1/datasets/r/c87a5804-ed47-4ffb-8d96-9ce3b559e699`（JSON，坐标顺序为 [lat, lon]，含 rateTables） | 552 条，IdF 286 条 |
| IDFM P+R | `https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/parking_relais_idf` | 78 条，Licence Ouverte v2.0 |
| IRVE 全国库 | `https://static.data.gouv.fr/resources/base-nationale-des-irve-data-gouv-infrastructures-de-recharge-pour-vehicules-electriques-donnees-statiques/<日期>/consolidation-etalab-schema-irve-statique-v-2.3.1-<日期>.csv`；最新链接从 `https://www.data.gouv.fr/api/1/datasets/5448d3e0c751df01f85d0572/` 取 | 107 MB，需断点续传；用 `consolidated_longitude/latitude` 过滤 |
| OSM | 只能用 `https://www.openstreetmap.org/api/0.6/map?bbox=w,s,e,n`，每块 ≤ 约 0.006°；块间隔 1 秒，避免滥用 | 全大区不可行（约三万块） |
| 数据集目录（巴黎） | `…/catalog/datasets?limit=100&offset=N&select=dataset_id,records_count` 后在本地过滤；**不要用 `search=`**（返回不相关结果） | |

## 2. 本环境不可用/不可靠的

| 项目 | 现象 | 处理 |
|---|---|---|
| Geofabrik、Overpass | 域名已放行，但代理报 `ws_closed_mid_exchange`，10+ 次重试均失败 | 改用 GitHub Actions 下载（待用户确认）或换网络 |
| PRIM | 403，需 API 密钥 | 申请密钥 |
| `data.valdemarne.fr` | HTTP 502，主机不可达 | 待查替代入口 |
| `www.gentilly.fr` | 持续断开 | 人工取市镇法规 |
| data.gouv.fr 搜索 `/api/1/datasets/?q=` | 对所有关键词返回 0 条 | 用已知 dataset id 直接取 |
| 商家官网（Auchan、Carrefour、Westfield 等） | 不在放行列表，curl 无法连接 | 不绕过；用网页搜索/读取工具逐页查看，清单见 `manual-check-websites.md` |

## 3. 踩坑与通用做法
- 代理对放行域名也会**间歇性断开**：所有请求必须带重试（`scripts/datasources/api.py` 的 `get()` 重试 8 次）；`curl` 要加 `--compressed`，否则偶尔得到 gzip 乱码。
- URL 里的括号、引号、空格必须用 `--data-urlencode`，不要手拼。
- 大文件用 `curl -C -` 断点续传（`download_resumable.sh`）。
- 只读 Python 用 `python3 -I` 运行。
- 巴黎数据止于市界：Gentilly 行政区内路边车位官方数据为 0。
- "3km 范围"为直线距离，中心点 48.8135N, 2.344E。

## 4. 脚本（`scripts/datasources/`）
- `api.py`：带重试的 HTTP/JSON 助手。
- `paris_export_3km.py`：导出巴黎车位/停车场的 3km 数据。
- `osm_tiles_gentilly.sh`、`osm_tiles_samples.sh`：OSM API 分块下载（Gentilly 与 Créteil/Vélizy/La Défense 抽样）。
- `osm_analyze.py`：统计 OSM 停车场、字段完整度、商超 150 m 内停车场。
- `download_resumable.sh`：断点续传下载。
- 注意：脚本里的输出目录是本次会话的临时目录，复用前请改路径。

## 5. 按视野加载的图层（2026-11-28 起）
- `scripts/build_layers.py <irve.csv> <paris_sp.json>` 生成 `web/static/layers/{ev,pmr,delivery}/{cx}_{cy}.json`（0.05° 网格）和 `index.json`。前端缩放 ≥ 12 才按视野请求格子。
- 充电桩：全国 IRVE 库按 BBOX 过滤后以 `id_station_itinerance` 聚合成站（约 2440 个，原约 2.5 万行 pdc）；巴黎 Bélib' 已包含在内，不再单独加载 `ELECTRIQUE` 路边记录。
- 无障碍（GIG/GIC，4666 段）和送货区（LIVRAISON，9291 段）仅巴黎有数据（opendata.paris.fr，分页 `records` + `order_by=id_old`；`exports/json` 对大查询会被代理断开）。送货区无时段字段，页面只显示位置和车位数，"时段见路牌"。
- 重新生成：下载 IRVE CSV（见第 1 节），用上面的分页取巴黎数据，再运行脚本。

## 6. 扩展到整个法兰西岛（2026-11-28）
- 显示范围：`web/src/lib/config.ts` 的 `BBOX` 与 `scripts/add_idf_places.py`、`scripts/build_layers.py` 同为 (48.10–49.25N, 1.40–3.56E)。
- `scripts/add_idf_places.py` 现合并：IDFM P+R（全大区）、国家停车场库 BNLS（transport.data.gouv.fr，ODbL）、Saemes、Indigo；与已有停车场 80 m 内去重（巴黎开放数据 > BNLS > Saemes > Indigo）。BNLS 在大区仅 192 条（巴黎 135、92 省 49、其余各 ≤3），不是全覆盖。
- 代理断线时用 `CACHE_DIR=<目录>` 指向预下载的 `bnls.csv/saemes.csv/indigo.json/pr.json`。
- 充电桩图层重建到全大区（6749 站）：`python3 -I scripts/build_layers.py <irve.csv> -`（`-` 表示保留已有的巴黎无障碍/送货区图层）。
- 前端：`web/scripts/build-place-tiles.mjs` 在 dev/build/check 前把 places.json 切成 0.1° 分块（`static/places/`，不提交）；首页缩放 ≥ 10 才按视野请求。完整数据只在服务端用（`$lib/server/places`）。
- OSM 批量导入（`osm-` 前缀）只出现在地图卡片，不生成详情页/城市页/导出文件，避免静态文件数超过 Cloudflare Pages 20000 上限和 25 MiB 单文件限制。

### 域名放行后新增（`scripts/add_idf_opendata.py`）
- GPSO「Parkings」（51 条，Licence Ouverte）→ places（去重后新增 9 条，`gpso-` 前缀）；Rueil-Malmaison 的地下/立体停车场；GPSO「zones-de-stationnement」→ 8 个市镇的路边规则（Boulogne-Billancourt、Issy、Vanves、Chaville、Sèvres、Meudon、Ville-d'Avray、Marnes-la-Coquette），只写数据里有的时段/限时，**价格、节假日、8 月数据集未提供，已在说明里注明**。
- 官网直读（遵守 robots.txt、低频）：Nanterre（高）、Versailles（低：页面三张价格表与分区的对应关系无法从文本确定，且未写收费日）。
- 未采到：Saint-Denis 官网（www.ville-saint-denis.fr 仍被代理 403）、Boulogne 官网价格页（找不到官方页，第三方互相矛盾）、Argenteuil（418，拒绝自动访问）、Montreuil、Courbevoie、Vélizy 2 不可达；93/78/91/95/77 省级开放数据门户域名不通或没有可用的停车数据集（data.hauts-de-seine.fr 不存在，实际是 opendata.hauts-de-seine.fr，已用）。
- Hauts-de-Seine `fr-219200243-stationnement`（5139 个点，Clichy 路边车位，类型只有 PAYANT 等）未导入：无时段、无价格。

### 仍被拦截 / 待处理
| 数据源/页面 | 状态 |
|---|---|
| data.hauts-de-seine.fr / opendata.hauts-de-seine.fr、data.seinesaintdenis.fr、data.yvelines.fr、data.essonne.fr、data.val-doise.fr、data.seine-et-marne.fr、data.iledefrance.fr、data.seineouest.fr（GPSO「Parkings」数据集，Licence Ouverte） | 代理 403，未绕过 |
| geo.api.gouv.fr、api-adresse.data.gouv.fr（反查市镇名） | 不可达 |
| Geofabrik、Overpass | 不可达（OSM 靠 `update-osm.yml`） |
| www.versailles.fr（stationnements-et-parkings/tarifs-de-stationnement.htm）、www.nanterre.fr（payer-son-stationnement-a-nanterre）、ville-saint-denis.fr（stationner-à-saint-denis、stationnement-à-la-plaine）、www.seineouest.fr（Guide_stationnement_MEU_2026.pdf，Boulogne-Billancourt 等） | 域名不在允许列表；第三方网页对时段/价格互相矛盾，**不采用**，待放行后读取官方页 |
| Argenteuil、Montreuil、Courbevoie 等其他城市官网、商场官网 | 同上，未读取 |

### 商场官网补读（域名放行后）
- Val d'Europe（Klépierre 官方页）：7000 车位免费，新增；坐标取自页面。Westfield Les Ulis 2 官方页只写 2500 车位（纠正原 3200），免费规则改为"未写，待核实"；Bercy 2 官方页确认 2300 位、免费 3 小时、周一至周六 7–22 点，置信度升为高。
- 仍读不到：Évry 2（重定向到 lespotevry.fr，未放行）、Bay 2（重定向到 centre-commercial.fr）、Les 3 Fontaines（403）、Paris Nord 2、Les Arcades、Les Passages、So Ouest、Vill'up、Aéroville 自有站、Bobigny 2、Val de Fontenay（官网页面无停车文字，可能由脚本渲染）、Vélizy 2 自有站。需放行重定向目标域名或人工查看。

## 6. 运营商官网价格（2026-11-28）
读取 Effia（www.effia.com/parking/…）和 Indigo（www.indigoneo.fr）公开页面，低频（Effia 间隔 4 秒，Indigo 遵守 Crawl-delay 30 秒），遵守 robots.txt，只记录页面"Tarifs sur place · Voiture"表里明确写出的价格，来源链接即原页面。
- 补上 20 个 P+R（Effia）的现场价目（30 分钟、1/3/6/12/24 小时）。
- 没补：Indigo 的 7 个页面没有价格表（动态加载，读不到）；Effia 的 Bois-le-Roi Nord、Gagny、Herblay 页面没有价格表，Le Raincy 页面 404。这些保持"暂无数据"。
- 订阅价、Navigo 月票价不进价目表。

### 重定向域名放行后（第二轮）
- Évry 2（Le Spot Évry，www.lespotevry.fr）：官方页写停车免费、5300 位（带星号，条件未写）；已录入，置信度中，坐标由地址库近似。
- Bay 2：重定向目标 www.centre-commercial.fr 对自动访问返回 403，未绕过，待人工查看。
- Saint-Denis（93）：`ville-saint-denis.fr` 现在 301 跳到 `www.saintdenis.fr`，该站内容是 Saint-Denis de La Réunion 的「Commune nouvelle」，不是 93 的市政站，不采用；93 的路边规则仍待人工提供官方页面。

## 7. 扩展到法国全国（2026-11-28）
- 显示范围：法国本土（`BBOX` = 41.2–51.2N, -5.6–9.8E，在 `config.ts`、`add_idf_places.py`、`build_layers.py`、`validate_data.py` 保持一致）。
- 全国停车场：BNLS（全国 826 条）+ Saemes + Indigo（全国）去重后并入 places（1327 个，其中大区外约 600 个）。**全国没有统一的 P+R 开放库**（IDFM 的 P+R 只覆盖大区）。
- 全国充电桩：IRVE 全国库 48720 站，分块 0.1°（4765 个文件，28 MB）；前端按每层的 `cell` 字段读取（`layers.ts`）。
- 静态文件预算：Cloudflare Pages 上限 20000 个文件。只给法兰西岛内的非 OSM 地点生成详情页/城市页（`web/src/lib/detailRule.mjs`），其他地点只在地图卡片显示并链接到来源；当前构建约 8700 个文件。

### 大城市开放数据（`scripts/regions/add_city_opendata.py`，前缀 mrs-/tls-/nan-/lyon-）
| 城市 | 来源 | 内容 |
|---|---|---|
| Marseille | data.ampmetropole.fr（ODS）`parking`、`parking-relais-localisant` | 65 个点，仅位置/车位数，无价格 |
| Toulouse | data.toulouse-metropole.fr（ODS）`parcs-de-stationnement`、`parkings-relais` | 15 个点，含价格与 gratuit 标志 |
| Nantes | data.nantesmetropole.fr（ODS）`parkings-publics-nantes`、`parcs-relais-nantes-metropole`、`…tarification-horaire` | 6 个点（其余与 BNLS 重复）；价格按名称精确匹配 |
| Lyon | download.data.grandlyon.com：WFS `parkings-des-operateurs-…`（含价格）+ `pvo_patrimoine_voirie.pvoparking`（收费类型 Gratuit/Payant/Zone bleue） | 891 个点 |
- 第二轮（门户地址经网页搜索确认并放行后）：Strasbourg（data.strasbourg.eu ODS `parkings`，38 条，去重后新增 16，无车位数/价格）、Montpellier（data.montpellier3m.fr CKAN：parkings en ouvrage + 轨道 P+R，大部分与 BNLS 重复，新增 2）、Lille（data.lillemetropole.fr geoserver OGC API：ilévia P+R 12 条，新增 7；停车场实时库接口返回 0 条，未用）。
- 未采到：
  - Bordeaux：Opendatasoft 数据中心上的「Parkings données techniques」（89 条）有车位数但**没有坐标**，路边/居民区数据集是线几何，未导入；data.gouv 另有 2024 年价格表，需要地址库做地理编码后才能用。
  - Rennes：`api-parkings-rennes-metropole` 在中心上 0 条；`data.rennesmetropole.fr` 目录接口不通。
  - Grenoble：新门户 data.grenoblealpesmetropole.fr 接口不通。
  - Nice：opendata.nicecotedazur.org 是 CKAN，停车 GeoJSON 为 2014 年数据，太旧。
  - Angers、Dijon 等未找到可用接口。
- 以上城市只给了停车场/P+R；路边车位和价格分区（如 Toulouse `stationnement-sur-voierie` 28961 条、Nantes `stationnement-nantes-zones`、Bordeaux `bor_sigstapayant` 1117 段、Rennes `stationnement_payant_rennes`）未导入，需要另行建模。

## 路边停车图层（OSM）
- `scripts/build_osm_street.py street.geojson` 生成 `web/static/layers/street/`（仅法兰西岛，0.05° 网格）并更新 `index.json`；由 `update-osm.yml` 每周运行。
- 收录两类：`amenity=parking` + `parking=street_side/lane/on_kerb/half_on_kerb`；街道路段上的 `parking:left/right/both`（及 `parking:lane:*`）取路段中点。值为 `no/separate` 的一侧不收。
- 普通小型停车场（如 Place Camille Blanc）仍走 `add_osm_places.py`，该脚本不按车位数过滤，只排除路边类和私有/仅顾客；与已有地点 60 m 内视为重复。
- 收费/限时只采用 OSM 的 `parking:fee/condition` 标签，没有的显示"待核实"，不猜测。真实数据在首次运行 "Update OSM parking" 后生成（沙箱连不上 Geofabrik/Overpass，仅用模拟数据做过单测）。

### 路边停车面的轮廓（2026-11-29）
- `build_osm_street.py` 对 `amenity=parking` + `parking=lane/street_side/on_kerb/half_on_kerb` 的面保留简化后的外环 `pg`（5 位小数、约 1.5 m 容差，跨度 >2 km 的疑似错误面丢弃）；前端缩放 ≥15 画彩色多边形（绿免费/橙收费/灰待核实），点击弹窗与线段一致。数据在下次 OSM 更新后生成。

## 7. 市镇路边停车分区数据（2026-11-29 调研）
背景：OSM 在大巴黎郊区几乎没有路边停车标注（例如 Antony 不到 1% 的道路有标注），用户看到很多免费路边车位而地图上没有。目标：找官方/开放的路边分区数据；只有"收费区范围面"完整的市镇才做推断。

### 已采集（`scripts/build_zone_streets.py`，写入 `web/static/layers/street/`，每周由 `update-osm.yml` 重新生成）
| 数据源 | 取法 | 授权 | 覆盖 | 内容与可信度 |
|---|---|---|---|---|
| Saemes「Zones de stationnement voirie」 | `https://opendata.saemes.fr/api/explore/v2.1/catalog/datasets/zones-de-stationnement-voirie-saemes/exports/geojson`（data.gouv.fr 数据集 57c8f98f…） | Licence Ouverte | **仅 Gentilly**（19 个面：红/橙/绿区）| 面、时段、限时、价格、价格生效日 2018-01-01；运营商官方，高 |
| Versailles Grand Parc「Stationnement」 | ArcGIS `services2.arcgis.com/YECJCCLQCtaylXWh/…/Stationnement/FeatureServer/3`（data.gouv.fr 数据集 59ae1071…） | data.gouv.fr 未标明授权（公共机构公开数据，按 CRPA 可再利用，需署名；已在卡片注明来源） | Versailles 全市 750 个街道面：PAYANT / GRATUIT（**明确标注免费**）+ 时长限制 | **2017 年发布，可能已过时**，卡片只显示来源，置信度中 |
| Argenteuil「Le stationnement payant à Argenteuil」 | ArcGIS `services.arcgis.com/r0pok8eBaO080DqT/…/FeatureServer/0`（data.gouv.fr 数据集 6799709e…） | 未标明（同上） | 73 段收费街道（线），zone verte / rouge | 只列收费街道，没有范围面，**不做推断**；无价格/时段 |

### 推断层（仅 Gentilly）
Saemes 给出了完整的收费区面 → 市镇边界（geo.api.gouv.fr 轮廓）内、收费区面外 12 m 的居住类道路（residential / living_street / unclassified，OSM）≥ 16 级画浅绿虚线，标"可能免费（待核实）"，卡片写明依据（数据源、日期）。当前 19 段、约 1.9 km（Gentilly 绝大部分街道本就收费）。白名单在脚本的 `INFER`：只有数据源给出完整范围面的市镇才能加入。没有范围面的市镇不推断（不确定就不猜）。

### 已调研但未采集
| 数据源 | 原因 |
|---|---|
| Antony（Rue de la Station 一带） | 市镇有 4 个区（紫/橙/绿/白），但**没有任何开放几何数据**；ville-antony.fr 对程序返回 403；第三方（Yespark、Parkopedia）价格互相矛盾，不采用。已有的 Antony 路边规则（第三方、低置信度）保留。需要市政厅提供 SIG 文件或人工描点 |
| GPSO「Linéaires de stationnement」/ zones-de-stationnement | 已在第 6 节采集 8 个市镇的规则文字 |
| Saint-Germain-en-Laye「Localisation des horodateurs」（lov2，2025） | 只有收费机位置点，没有区范围；可作为"此处附近有收费"线索，暂未导入 |
| DiaLog（全国交通管制法规库，lov2） | 数据以管理者主动填报，法兰西岛覆盖很少，且不含"免费"信息 |
| Cerema「Le stationnement public en 2015 / 2019 年改革调查」 | 市镇统计数字，无几何 |
| transport.data.gouv.fr 目录（818 个数据集） | 只有 BNLS（已用）、Indigo、Saemes 停车场；没有法兰西岛路边分区 |
| 省级门户 92/93/94/78/91/95/77 | 本环境多数域名不通，或没有路边停车数据集（第 6 节） |
| Levallois、Issy 等在 data.gouv.fr 的数据集 | 只有送货区/PMR/两轮车位，无收费范围 |
| Overpass / Geofabrik | 本环境仍无法连接（`ws_closed_mid_exchange`）；OSM 靠 GitHub Actions；本地验证用 `scripts/datasources/osm_xml_roads.py` 转 OSM API 分块 |

### 7.1 Antony（2026-11-29 实验）：市长令逐街列表 + OSM 路网
- 来源：Antony 市长令 **AR24/09/0586**（2024-10-04，"Arrêté général réglementant la circulation et le stationnement à durée limitée"，ville-antony.fr 公开 PDF，已取回）。它**逐街列出**紫区（1 h）、橙区（2 h）、绿区（8 h）、白区（免费、半天、需停车盘）和红区（禁停，仅限划线位）的街道及起止路段，并废止此前所有同类市长令。城市官网对程序请求返回 403（未绕过）；PDF 经网页读取工具取得后用 `pdftotext` 提取。
- 转录数据已迁入私有的 Cloudflare D1（`parking-rules`）和 R2（`parking-pipeline`），不再放在公开仓库；构建时由 `pipeline/export_layers.py` 并入图层。新增市镇改走自动流水线（见 `docs/pipeline.md`），或临时手工转写后用 `pipeline/migrate_orders.py <目录>` 导入。
- 匹配：按街道名（去重音/连字符/冠词，"Onze"="11"）匹配市镇边界内的 OSM 道路。
  - 整条街只属于一个区 → 按区上色（付费橙 / 白区免费蓝）。
  - 有路段限定（"de X à Y"）、单双号侧、多个区、红区 → **灰色"待核实"**，卡片列出全部条款，不猜哪一段。
  - 名字核心相同但类型词不同（如 Rue / Avenue d'Alembert）→ 不画也不推断。
- 推断：市镇内、名字不在市长令里、OSM 为 residential / living_street / unclassified 且非私有（`access`、名字以 Résidence 等开头）的道路 → 浅绿虚线"可能免费（待核实）"，卡片写"该街不在 AR24/09/0586 中"。该判断依赖"令里没列 = 不受此令管"（令中第 1 条废止旧令），但私人道路、禁停、居民专用、临时令等仍可能适用，所以只标"待核实"。
- 结果（OSM 2026-11-29，本地用 OSM API 分块路网）：画出 238 段（付费 56、免费 19、待核实 163）、推断 564 段（约 80 km）；"Rue de la Station" 被推断为"可能免费"。令里有 6 条街在 OSM 找不到（Contre allée du Général de Gaulle、Place Auguste Mounié、Place Firmin Gémier、Place René Cassin、Rue Henri Lasson（OSM 为步行街，被跳过）、Rue d'Alembert（OSM 为 Avenue））。
- 每周更新：`update-osm.yml` 的 roads 导出新增 `access` 标签；市长令逐街数据不再由该脚本读取，改由 D1 在构建时并入。
- 局限：令发布于 2024-10；之后若修订需重新转录。时段文字为法语原文；未核对现场标志。
