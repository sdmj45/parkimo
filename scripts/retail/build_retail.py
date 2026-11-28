"""Master data lives in data/retail_parking.csv. This script regenerates docs/retail-parking.md from it.
Usage: python3 -I scripts/retail/build_retail.py  (run from repo root)"""
import csv
rows=list(csv.DictReader(open('data/retail_parking.csv',encoding='utf-8')))
o=["# 商场/超市停车信息（自动生成，主数据：`data/retail_parking.csv`）","",
"置信度：高=官方页面明确写；中=官方未写或仅第三方；低=第三方且可能过时。发布前须人工核对。","",
"| 场所 | 地点 | 部门 | 车位 | 免费规则 | 超时收费 | 停车场/营业时间 | 置信度 | 来源 | 备注 |","|---|---|---|---|---|---|---|---|---|---|"]
for r in rows:
    src=" ".join(f"[{i+1}]({u})" for i,u in enumerate(r['sources'].split('|')) if u)
    o.append("| "+" | ".join([r['name'],r['commune'],r['dept'],r['spaces'] or '未查到',r['free_rule'] or '未查到',r['paid_rate'] or '—',r['hours'] or '未查到',r['confidence'],src or '—',r['notes'] or '']).replace('\n',' ')+" |")
open('docs/retail-parking.md','w',encoding='utf-8').write("\n".join(o)+"\n")
print(len(rows),'rows')
