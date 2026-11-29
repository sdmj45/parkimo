# CLAUDE.md

## 项目定位与技术栈
- parking：巴黎及法兰西岛停车位地图网站（网页 + PWA，免费）。
- 技术栈：SvelteKit 3（adapter-static）+ MapLibre，部署 Cloudflare Pages；Node 22。路径 /fr /en /zh。

## 核心目录结构（一级）
- `web/` — SvelteKit 前端（数据在 `web/src/lib/data/places.json`）
- `scripts/` — 数据脚本（`build_places.py` 生成 places.json）
- `data/` — 调研数据（retail_parking.csv）
- `docs/` — 数据源与调研文档

## 常用命令（优先最小范围）
- 单测（在 web/ 下）：`npx vitest run src/lib/rules.test.ts`；全量：`npm test`
- 开发/构建（在 web/ 下）：`npm run dev` / `npm run build`
- 类型检查：`npm run check`
- 数据校验（仓库根）：`python3 scripts/validate_data.py --report docs/data-quality.md`（错误使 CI 失败，警告只入报告）
- lint：待配置
- typecheck：待配置
- build：待配置

## 工作规则（省 token）
- 先用 grep/Glob 定位，只读相关文件；不通读仓库。
- 跳过依赖、编译产物、生成物、数据目录（node_modules、dist、build、lock 文件、data/ 等）。
- 命令输出用 tail/grep 过滤，不输出整个文件。
- 最小改动，只做局部编辑；不改无关代码、不大范围重构。
- 先跑相关测试，范围大或风险高再跑全量。
- 复杂任务先说方案再动手；删文件、改数据库结构、覆盖关键配置前先确认。

## 红线与约定
- 严禁输出或提交密钥/环境变量文件（.env、.dev.vars 等）。
- 不删除或修改外部平台验证文件。
- 不覆盖无关改动；未经授权不 commit/push。
- 不编造数据或测试结果。
- 默认简体中文沟通，汇报简明。

## 文档索引
- `docs/deploy.md` — 部署、环境变量、功能开关、法律页待填项
- `docs/data-sources.md` / `data-quality.md` / `data-size.md` — 数据来源、质量报告、体积预案
- `docs/pipeline.md` — 路边停车规则 AI 流水线（D1/R2 私有存储、Secrets、运行方式）
- `docs/map-icons.md` — 地图图标、聚合、图例和复用方法
- `docs/quality.md` — 测试与 Lighthouse 记录；`docs/street-rules.md` — 路边规则
- 按需读取，不展开正文。

## 压缩上下文时
保留：已改文件列表、关键决策、测试结果、未完成事项。
