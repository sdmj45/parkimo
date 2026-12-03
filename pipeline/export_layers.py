#!/usr/bin/env python3
"""构建网站时运行：从 D1 读取已核对的分段，合并进 web/static/layers/street/（只存在于构建产物，不提交进仓库）。
用法：python3 -I pipeline/export_layers.py      无 Cloudflare 凭据或 D1 为空时什么也不做（保持仓库里已有的图层）。
日志只打印数量。"""
import json, math, os, sys, urllib.parse
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE); sys.path.insert(0, os.path.join(ROOT, "scripts"))
import cf
from overrides import apply_overrides, apply_feature_overrides, trace_feature_overrides, pop_trace
OUT = os.path.join(ROOT, "web/static/layers")
CELL = 0.05
SELF = ("pipeline", "antony")  # 本脚本写入的来源；antony 旧记录由迁移后的 D1 数据取代


def features(rows):
    out = []
    for r in rows:
        lines = json.loads(r["geom"]) if r["geom"] else []
        host = urllib.parse.urlparse(r["source_url"] or "").netloc
        for k, g in enumerate(lines):
            if len(g) < 2: continue
            mid = g[len(g) // 2]
            f = {"id": f"pl-{r['id']}-{k}", "o": "pipeline", "g": [[round(p[0], 5), round(p[1], 5)] for p in g], "l": r["length_m"], "a": r["street"], "y": round(mid[1], 5), "x": round(mid[0], 5),
                 "d": (r["checked_at"] or "")[:10], "sn": host or None}
            if r["kind"] == "infer": f["i"] = 1
            else:
                f.update({"f": r["fee"], "z": r["zone"] and ("zone " + r["zone"]), "t": r["text_fr"], "te": r["text_en"], "tz": r["text_zh"], "q": r["quote_fr"],
                          "e": " · ".join(x for x in (r["source_ref"], r["source_date"]) if x) or host})
                if r["partial"]: f["pt"] = 1
            out.append({k: v for k, v in f.items() if v not in (None, "")})
    return out


def export_zones(st):
    """市镇级收费区域 → web/static/layers/commune_zones.json（只含已核对的；没有数据就不写文件，前端容错）"""
    rows = st.query("SELECT z.*, c.name FROM commune_zones z JOIN communes c ON c.insee=z.insee WHERE z.status='verified' AND z.min_lon IS NOT NULL ORDER BY z.insee, z.id")
    if not rows: return 0
    by = {}
    for r in rows:
        o = by.setdefault(r["insee"], {"n": r["name"], "b": [round(r["min_lon"], 4), round(r["min_lat"], 4), round(r["max_lon"], 4), round(r["max_lat"], 4)], "z": []})
        host = urllib.parse.urlparse(r["source_url"] or "").netloc
        o["z"].append({k: v for k, v in {"z": r["zone"], "f": r["fee"], "p": r["price_fr"], "h": r["hours_fr"], "q": r["quote_fr"], "e": " · ".join(x for x in (r["source_ref"], r["source_date"]) if x) or host, "d": (r["checked_at"] or "")[:10]}.items() if v})
    os.makedirs(OUT, exist_ok=True)
    json.dump(list(by.values()), open(os.path.join(OUT, "commune_zones.json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"D1 → 市镇级区域：{len(by)} 个市镇，{len(rows)} 个区域")
    return len(rows)


def main():
    if not cf.configured(): print("无 Cloudflare 凭据：跳过 D1 图层导出。"); return 0
    st = cf.Store()
    rows, off = [], 0
    while True:
        b = st.query("SELECT * FROM segments WHERE geom IS NOT NULL ORDER BY id LIMIT 300 OFFSET ?", (off,))
        rows += b; off += 300
        if len(b) < 300: break
    # 叠加管理员覆盖层后，再只保留 verified（管理员可把 review 改成 verified 发布，或改成 review 隐藏）
    rows = [r for r in apply_overrides(rows, st.query("SELECT * FROM segment_overrides")) if r["status"] == "verified"]
    export_zones(st)
    fovs = st.query("SELECT * FROM street_feature_overrides") if st.query("SELECT name FROM sqlite_master WHERE type='table' AND name='street_feature_overrides'") else []
    if not rows and not fovs: print("D1 里还没有已核对的分段：保持现有图层。"); return 0
    fs = features(rows)
    d = os.path.join(OUT, "street"); os.makedirs(d, exist_ok=True)
    cells = defaultdict(list)
    for fn in os.listdir(d):
        if fn.endswith(".json"): cells[fn[:-5]] = [f for f in json.load(open(os.path.join(d, fn), encoding="utf-8")) if not rows or f.get("o") not in SELF]
    for f in fs: cells[f"{math.floor(f['x'] / CELL)}_{math.floor(f['y'] / CELL)}"].append(f)
    if fovs:
        print(f"后台街段修改：{apply_feature_overrides(cells, fovs)} 条已叠加（共 {len(fovs)} 条记录）")
        print("\n".join(trace_feature_overrides(cells, fovs))); pop_trace(cells)
    total = 0
    for c, l in cells.items():
        p = os.path.join(d, c + ".json")
        if not l:
            if os.path.exists(p): os.remove(p)
            continue
        json.dump(l, open(p, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":")); total += len(l)
    ip = os.path.join(OUT, "index.json"); idx = json.load(open(ip))
    idx["layers"]["street"] = {"count": total, "cells": sorted(c for c, l in cells.items() if l), "cell": CELL}
    json.dump(idx, open(ip, "w"), separators=(",", ":"))
    print(f"D1 → street 图层：合并 {len(fs)} 条（{len(rows)} 条分段）；street 图层共 {total} 条")
    return 0


if __name__ == "__main__": sys.exit(main())
