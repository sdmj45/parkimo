# 数据体积预案
- 浏览器端：已按视野加载（`web/scripts/build-place-tiles.mjs` 生成 0.1° 网格分块，格子数超过 6000 自动加倍边长），完整数据不进 JS 包。
- 仓库端：`web/src/lib/data/places.json` 是单文件，GitHub 单文件上限 100 MB。每周 OSM 工作流在开 PR 前检查，超过 90 MB 就中止并报错。
- 触发后的做法：把 places.json 改为按大区（dept 或经纬度网格）拆成多个文件，由 `build_places.py`/`add_osm_places.py`/`server/places.ts` 读写时合并；建议先跑 `scripts/dedupe_places.py` 降低体积。当前数据远低于阈值，未提前拆分。
- 去重：`python3 -I scripts/dedupe_places.py --dry-run` 先看会合并多少对；规则见脚本头部说明。
