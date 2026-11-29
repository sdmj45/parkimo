#!/usr/bin/env python3
"""把巴黎官方路边车位（opendata.paris.fr stationnement-voie-publique-emplacements，Licence Ouverte/ODbL）
并入 web/static/layers/street/，在 build_osm_street.py 之后运行；可重复运行（先清掉旧的 pst- 记录）。
用法: python3 -I scripts/add_paris_street.py paris_street.json
  paris_street.json = exports/json?select=regpri,regpar,typsta,arrond,placal,locsta,typevoie,nomvoie,parite,geo_point_2d&limit=-1
只收小汽车车位（PAYANT MIXTE / PAYANT ROTATIF / GRATUIT / AUTRE REGIME）；两轮、送货、无障碍(GIG/GIC)、租赁、充电、大巴不收
（送货/无障碍已在各自图层）。同一条街同一侧同一制度的点沿街串成路段（间隔 >60 m 或长度 >200 m 断开）。
没有价格字段：价格只写 fee=paid/free，具体费率不猜（前端显示"待核实"）。AUTRE REGIME 不判断收费。
同位置（30 m 内）的 OSM 路边记录会被官方数据取代，避免重复。"""
import json, math, os, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DIR = os.path.join(ROOT, "web/static/layers/street")
CELL = 0.05
KEEP = {"PAYANT MIXTE": "paid", "PAYANT ROTATIF": "paid", "GRATUIT": "free", "AUTRE REGIME": None}
GAP, MAXLEN = 60, 200
KX, KY = 73000, 111000  # 巴黎纬度下 1° ≈ m

def simplify(pts, tol=1.5e-5):
    if len(pts) < 3: return pts
    (x1, y1), (x2, y2) = pts[0], pts[-1]
    dx, dy = x2 - x1, y2 - y1
    n = math.hypot(dx, dy)
    best, idx = -1, 0
    for i in range(1, len(pts) - 1):
        x, y = pts[i]
        d = abs(dy * (x - x1) - dx * (y - y1)) / n if n else math.hypot(x - x1, y - y1)
        if d > best: best, idx = d, i
    if best <= tol: return [pts[0], pts[-1]]
    return simplify(pts[:idx + 1], tol)[:-1] + simplify(pts[idx:], tol)

def build(records, date):
    groups = defaultdict(list)
    for r in records:
        reg = r.get("regpri")
        if reg not in KEEP or not r.get("geo_point_2d"): continue
        name = " ".join(x for x in ((r.get("typevoie") or "").title(), (r.get("nomvoie") or "").title()) if x)
        key = (name, r.get("arrond"), r.get("parite"), reg, r.get("regpar"), r.get("typsta"))
        groups[key].append((r["geo_point_2d"]["lon"], r["geo_point_2d"]["lat"], r.get("placal") or 0))
    out = []
    for (name, arr, par, reg, regpar, typsta), pts in groups.items():
        ex = max(p[0] for p in pts) - min(p[0] for p in pts); ey = max(p[1] for p in pts) - min(p[1] for p in pts)
        pts.sort(key=lambda p: p[0] if ex * KX >= ey * KY else p[1])
        chunks, cur = [], [pts[0]]
        for a, b in zip(pts, pts[1:]):
            gap = math.hypot((b[0] - a[0]) * KX, (b[1] - a[1]) * KY)
            ln = math.hypot((b[0] - cur[0][0]) * KX, (b[1] - cur[0][1]) * KY)
            if gap > GAP or ln > MAXLEN: chunks.append(cur); cur = []
            cur.append(b)
        chunks.append(cur)
        for c in chunks:
            la = sum(p[1] for p in c) / len(c); lo = sum(p[0] for p in c) / len(c)
            k = sum(p[2] for p in c)
            f = {"id": f"pst-{abs(hash_id(name, arr, par, reg, regpar, typsta, c[0])):x}", "a": name or None, "p": (typsta or "").lower() or None,
                 "s": (par or "").lower() or None, "k": k or None, "f": KEEP[reg], "r": (regpar or "").lower() or None,
                 "y": round(la, 5), "x": round(lo, 5), "d": date, "o": "paris", "arr": arr, "e": f"regpri={reg}"}
            if len(c) > 1:
                g = simplify([[round(p[0], 5), round(p[1], 5)] for p in c])
                if len(g) > 1:
                    f["g"] = g; f["l"] = round(sum(math.hypot((b[0] - a[0]) * KX, (b[1] - a[1]) * KY) for a, b in zip(g, g[1:])))
            out.append({k: v for k, v in f.items() if v not in (None, "")})
    return out

def hash_id(*a):  # 稳定、与 PYTHONHASHSEED 无关
    import zlib
    return zlib.crc32(repr(a).encode())

def main(path):
    date = os.environ.get("OSM_DATE", "")
    feats = build(json.load(open(path, encoding="utf-8")), date)
    seen = set(); uniq = []
    for f in feats:  # crc 碰撞时补后缀，保证 id 唯一
        i = f["id"]; n = 1
        while f["id"] in seen: n += 1; f["id"] = f"{i}-{n}"
        seen.add(f["id"]); uniq.append(f)
    feats = uniq
    # 官方点的网格，用来清掉重复的 OSM 记录
    grid = defaultdict(list)
    for f in feats:
        for g in (f.get("g") or [[f["x"], f["y"]]]): grid[(int(g[0] * 3000), int(g[1] * 3000))].append(g)
    def near(x, y):
        cx, cy = int(x * 3000), int(y * 3000)
        return any(math.hypot((g[0] - x) * KX, (g[1] - y) * KY) < 30 for dx in (-1, 0, 1) for dy in (-1, 0, 1) for g in grid.get((cx + dx, cy + dy), ()))
    cells = defaultdict(list)
    removed = 0
    outlines = []  # 被取代的 OSM 记录若带面轮廓，转给官方记录，避免丢掉形状
    for fn in os.listdir(DIR):
        if not fn.endswith(".json"): continue
        keep = []
        for f in json.load(open(os.path.join(DIR, fn), encoding="utf-8")):
            if f["id"].startswith("pst-"): continue
            if 48.81 <= f["y"] <= 48.91 and 2.22 <= f["x"] <= 2.48 and near(f["x"], f["y"]):
                removed += 1
                if f.get("pg"): outlines.append(f)
                continue
            keep.append(f)
        cells[fn[:-5]] = keep
    for o in outlines:
        c = [f for f in feats if "pg" not in f and "g" not in f and abs(f["x"] - o["x"]) < 5e-4 and abs(f["y"] - o["y"]) < 5e-4]
        c = [f for f in c if math.hypot((f["x"] - o["x"]) * KX, (f["y"] - o["y"]) * KY) < 30]
        if c: min(c, key=lambda f: math.hypot((f["x"] - o["x"]) * KX, (f["y"] - o["y"]) * KY))["pg"] = o["pg"]
    for f in feats: cells[f"{math.floor(f['x'] / CELL)}_{math.floor(f['y'] / CELL)}"].append(f)
    total = 0
    for c, fs in cells.items():
        p = os.path.join(DIR, c + ".json")
        if fs:
            json.dump(fs, open(p, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":")); total += len(fs)
        elif os.path.exists(p): os.remove(p)
    ip = os.path.join(ROOT, "web/static/layers/index.json")
    idx = json.load(open(ip))
    idx["layers"]["street"] = {"count": total, "cells": sorted(c for c, fs in cells.items() if fs), "cell": CELL}
    json.dump(idx, open(ip, "w"), separators=(",", ":"))
    print(f"paris street: +{len(feats)} 路段, 取代 OSM 重复 {removed}, 街道图层共 {total}")

if __name__ == "__main__":
    main(sys.argv[1])
