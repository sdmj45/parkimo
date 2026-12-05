# 路边停车规则流水线（pipeline/）

目标：用免费的 Gemini 和 Groq API，自动把法兰西岛各市镇的路边停车规则采集、整理成结构化数据，不用人工逐城搜索。
**数据只存 Cloudflare 私有存储，不进公开仓库**：D1 库 `parking-rules`（结构化）+ R2 桶 `parking-pipeline`（原始 PDF/网页，按 `communes/<INSEE>/<日期>/` 归档）。Actions 日志只打印计数和"市镇名 + 原因代码"。

## 流程（`pipeline/run.py`，GitHub Actions `pipeline.yml` 每天 04:23 UTC）
1. **名单**：geo.api.gouv.fr 取部门下全部 INSEE 市镇（变量 `PIPELINE_DEPTS`，默认 `92`）。
2. **找页面**：Gemini + Google 搜索，找官方"停车"页和市长令 PDF（不收第三方站）。
3. **下载**：遵守 robots.txt、同主机限速 3 秒；403/验证页不绕过，记为 blocked → 人工清单。原文存 R2。
4. **解析**：`pdftotext -layout`（HTML 去标签），按 Article 切块；扫描件无文本层 → 人工清单。
5. **提取**（扫描版 PDF 先用 pdftotext，没有文字层就在流水线机器上用 tesseract 法语 OCR，前 12 页，免费、不占 API 额度）：每块同时交给两个模型（默认 Groq + GitHub Models，Gemini 额度小、作第三备用：前两个任一额度不够时由它补位；同提示词、同 JSON：街名、侧、起止、收费/免费、分区、最长时长、时段、原文引文）。街名必须真的出现在原文里，否则丢弃。
6. **交叉核对**：街名/侧/起止/收费/分区/时长/时段全部一致才 `verified`；不一致 → `review`（不公开）。
7. **OSM 校验**：用 Overpass 按 INSEE 取市镇道路；街名对不上 OSM → `review`。有起止路口的分段，找到唯一交点就按段截取（`part`）；找不到 → 整条街画出并标 `partial`，前端显示"收费（分段，以现场标志为准）"。
8. **三语说明**：英/中/法说明由结构化字段模板生成（不让 AI 自由翻译）；官方法语原文摘录单独存 `quote_fr`，前端折叠显示。
9. **写入 D1**。状态记在 `communes.status`（pending→discovered→fetched→published，失败 3 次或被拦 → manual）。已发布的市镇 90 天后自动重新处理（复查）。
10. 有新发布时自动触发 `deploy.yml`；部署时 `pipeline/export_layers.py` 从 D1 读出 verified 分段合并进 `web/static/layers/street/`（只在构建产物里，不提交）。

Cloudflare Workers AI（`cfai`）：用现有 `CLOUDFLARE_API_TOKEN`，该 token 需加 Account → Workers AI → Read 权限；默认 gpt-oss-120b / llama-3.3-70b（`CFAI_MODEL`、`CFAI_DAILY_CALLS` 可调）。Cerebras 现要绑支付方式才能激活 API，未启用（有 `CEREBRAS_API_KEY` 才参与）。

GitHub Models 不用新 key：工作流用自带的 `GITHUB_TOKEN`（`permissions: models: read`），默认 gpt-4.1-mini，回退 gpt-4o-mini 等（变量 `GITHUB_MODEL` 可指定；`GITHUB_DAILY_CALLS` 默认 120/天）。

免费额度：按天计数（`usage` 表），默认 Gemini 200 次/天、Groq 400 次/天（变量 `GEMINI_DAILY_CALLS` / `GROQ_DAILY_CALLS` 可调；`GEMINI_MODEL` / `GROQ_MODEL` 可换模型）。用完当天停，次日接着做。

## 需要在 GitHub Secrets 里填的（仓库 → Settings → Secrets and variables → Actions → New repository secret）
| Secret | 去哪里申请 | 权限/备注 |
|---|---|---|
| `GEMINI_API_KEY` | https://aistudio.google.com/apikey → Create API key（免费层，不用绑卡） | 免费层带 Google 搜索的调用有每日上限 |
| `GROQ_API_KEY` | https://console.groq.com/keys → Create API Key（免费层，不用绑卡） | 免费层有每分钟/每日请求和 token 限额，流水线按日计数并自动回退模型 |
| `CLOUDFLARE_API_TOKEN` | 已有（部署用）。到 https://dash.cloudflare.com/profile/api-tokens 编辑该令牌 | 需包含：**Account → D1 → Edit**、**Account → Workers R2 Storage → Edit**、Cloudflare Pages → Edit |
| `CLOUDFLARE_ACCOUNT_ID` | 已有 | Cloudflare 控制台右侧栏 / Workers & Pages 概览页 |

不要把 key 发到聊天里，直接填进 GitHub Secrets。

## 运行
- Actions → "Parking rules pipeline" → Run workflow：`task=run`（处理市镇，可指定 `dept`、`limit`）、`task=migrate`（把手工转写的市长令 JSON 迁入 D1/R2；Antony 已于 2026-11-29 迁完，仓库里的旧文件已删除）、`task=report`（只看进度和人工清单）。
- 本地试跑（不联网，用假数据）：`python3 pipeline/test_pipeline.py`；`PIPELINE_LOCAL=<目录>` 会改用本地 sqlite 和文件夹代替 D1/R2。

## 表
`communes`（进度、人工清单原因）、`documents`（R2 里的原始文件）、`segments`（分段规则 + 三语说明 + OSM 几何）、`usage`（每日额度）。结构见 `pipeline/schema.sql`。
人工清单原因代码：`no_pages` 没找到官方页面；`blocked` 站点拒绝自动访问；`unreadable` 页面打不开或无关；`no_text_or_rules` 无文本层（扫描件）或没有规则；`no_agreement` 两个模型没有一致结果；`error` 连续出错 3 次。

## R2 用量上限
Cloudflare 没有"超额自动封锁"开关，所以流水线自己限：每次写 R2 前统计 `r2_usage` 总量，超过 `R2_MAX_BYTES`（默认 8 GB，免费额度 10 GB）就抛 `R2Full` 并停止本次运行。建议再在 Cloudflare Billing → Notifications 加一条 R2 用量提醒。

## 市镇级收费区域（commune_zones）
文档只写收费区域、价格和时段而不列街名时（没有任何已核对街段的市镇），流水线另外提取“区域名 + 价格 + 时段”：同样两个模型一致（区域名、收费类别、价格数字、时段数字全部相同）才 verified，价格和时段只保留原文里能找到的字句，不改写不翻译。数据存在私有 D1 的 `commune_zones` 表，构建时由 `export_layers.py` 导出到 `web/static/layers/commune_zones.json`（不提交仓库）。前端点击某条状态未知的 OSM 街道时，按市镇外包框匹配，在详情里显示“该市镇的收费区域（街道待核实）”。仅有区域数据的市镇状态为 published，`manual_reason=zones_only`。

## 开放街景判定收费（试点，`pipeline/streetview.py` + `streetview.yml`）
只用 Mapillary / Panoramax（CC BY-SA，需署名），不用 Google 街景（条款禁止批量读取）。街段 25 m 内有 Mapillary 停车收费机（`object--parking-meter`），或近 4 年照片里读到地面/标志的"PAYANT"（读图顺序：本地 tesseract OCR 初筛 → z.ai glm-4.6v-flash（免费，`ZAI_API_KEY`；不得改用 FlashX 等付费型号）→ GitHub Models 视觉 gpt-4.1-mini（GITHUB_TOKEN，需 models: read）→ Gemini 备用） → `paid`；其余一律待核实，**绝不判 free**。结果（来源平台、图片/要素 ID、拍摄日期）存 D1 表 `streetview_fee`，暂不上图层；`street_feature_overrides` 里人工标过的街段跳过。验证：对 OSM 已有收费标签的街段做同样判定，报告召回和假阳性。
需要：`MAPILLARY_TOKEN`（仓库变量或 Secret；https://www.mapillary.com/developer 注册应用取 Client Token，已有则复用），`GEMINI_API_KEY`（已有，仅备用）。Actions → "Streetview fee pilot" 手动运行，参数 `dept`/`limit`/`validate`。
**试点结论（2026-12-05，92 省抽样 150 条）：** 收费机检测判出 12 条收费（8%），对 OSM 已标收费街段召回 5%，只能当辅助线索，没判出不等于免费；照片读「PAYANT」在免费额度下基本跑不通（本地 OCR 0 条，z.ai 免费 GLM 并发太低几乎全 429，GitHub Models 读图接口只回 "OK"，Gemini 额度很快用完）。已改为每天 09:30 UTC 自动跑一批（`streetview.yml` 定时），已判出收费的不再重判，结果累积在 D1 `streetview_fee`，暂不上图层。
