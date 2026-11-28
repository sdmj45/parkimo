#!/usr/bin/env python3
"""由 data/retail_parking.csv 生成 docs/osm-contribution.md：置信度为"高"的条目，列出可回馈 OSM 的标签建议。
只整理清单，不提交到 OSM。用法: python3 -I scripts/osm_candidates.py"""
import csv, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
# 只对"明确免费、对访客开放"的条目给出简单标签；其他条目只列事实，由 OSM 贡献者自行判断
SIMPLE_FREE = {"grand-sud", "velizy2", "parly2", "thiais-village", "rosny2", "carre-senart"}

rows = [r for r in csv.DictReader(open(os.path.join(ROOT, "data/retail_parking.csv"), encoding="utf-8")) if r["confidence"].startswith("高")]
out = ["# 回馈 OpenStreetMap 候选清单（只整理，未提交）", "",
       "来源：`data/retail_parking.csv` 中置信度为\"高\"的条目，由 `scripts/osm_candidates.py` 生成。",
       "",
       "提交前请注意：",
       "- 编辑 OSM 须遵守其贡献者条款：只写事实（是否免费、时长、车位数等），不要复制商家网站的整段文字或图片。",
       "- 标签只是建议；价格规则复杂的（如 `fee:conditional`）请由熟悉 OSM 的贡献者在现场或确认后填写。",
       "- 先在 OSM 上找到对应的 `amenity=parking` 要素再改，不要重复新建。",
       "", "| 地点 | 所在地 | 事实（来自官方页面） | 建议标签 | 来源 |", "|---|---|---|---|---|"]
for r in rows:
    tags = "`access=customers` `fee=no`" if r["id"] in SIMPLE_FREE else "（规则较复杂，见事实栏，人工判断）"
    spaces = f"；车位约 {r['spaces']}" if r["spaces"] else ""
    src = " ".join(f"[{i+1}]({u})" for i, u in enumerate(r["sources"].split("|")) if u.startswith("http"))
    out.append(f"| {r['name']} | {r['commune']} | {r['free_rule']}{spaces} | {tags} | {src} |")
out += ["", f"共 {len(rows)} 条。核对日期以 CSV 的 `checked` 列为准。"]
open(os.path.join(ROOT, "docs/osm-contribution.md"), "w", encoding="utf-8").write("\n".join(out) + "\n")
print(len(rows))
