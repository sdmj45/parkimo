#!/usr/bin/env python3
"""生成"路边停车"图层（OSM）到 web/static/layers/street/，并更新 index.json 的 street 项。
用法: python3 -I scripts/build_osm_street.py street.geojson
  street.geojson = osmium export 的结果，包含：
    1) amenity=parking 且 parking=street_side/lane/on_kerb/half_on_kerb（点/面）
    2) 带 parking:left / parking:right / parking:both（或 parking:lane:*）的街道路段（线）：点图层用路段中点，放大后用简化后的整条路段 g 画线，l 为长度(m)
范围仅限法兰西岛大区 BBOX（避免全国数据过大）；0.05° 网格分块，字段与其他图层一致（y/x/a/k…）。
收费/限时以 OSM 标签为准；没有标签的不猜测，留空（前端显示"待核实/暂无数据"）。
OSM 数据 © OpenStreetMap contributors, ODbL。"""
import json, math, os, shutil, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web/static/layers")
BBOX = (48.10, 49.25, 1.40, 3.56)  # 南,北,西,东；与 docs/data-sources.md 的大区范围一致
CELL = 0.05
KERB = {"street_side", "lane", "on_kerb", "half_on_kerb"}
NO = {"no", "separate", "no_parking", "no_stopping", "no_standing"}  # 这些值表示"此侧没有路边停车位"
SIDES = ("left", "right", "both")
COND = {"ticket": "paid", "free": "free", "disc": "disc", "residents": "residents", "customers": "customers", "private": "private"}
FEE = {"yes": "paid", "no": "free"}

def line_mid(coords):
    """沿线长度的中点 (lat, lon)；退化时取首点。"""
    segs = [(a, b, math.hypot((b[1] - a[1]) * 111000, (b[0] - a[0]) * 73000)) for a, b in zip(coords, coords[1:])]
    total = sum(s[2] for s in segs)
    if not total: return coords[0][1], coords[0][0]
    half = total / 2
    for a, b, d in segs:
        if half <= d:
            r = half / d if d else 0
            return a[1] + (b[1] - a[1]) * r, a[0] + (b[0] - a[0]) * r
        half -= d
    return coords[-1][1], coords[-1][0]

def simplify(pts, tol=1.5e-5):
    """Douglas-Peucker 简化（度，约 1.5 m）；返回 [[lon,lat],...]，坐标保留 5 位小数。"""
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

def length_m(pts):
    return sum(math.hypot((b[0] - a[0]) * 73000, (b[1] - a[1]) * 111000) for a, b in zip(pts, pts[1:]))

def center(g):
    pts = []
    def walk(c):
        if c and isinstance(c[0], (int, float)): pts.append(c)
        else:
            for x in c: walk(x)
    walk(g["coordinates"])
    return sum(p[1] for p in pts) / len(pts), sum(p[0] for p in pts) / len(pts)

def outer_ring(g):
    """Polygon / MultiPolygon（取面积最大的一块）→ 简化后的外环 [[lon,lat],...]；少于 3 个点或过大(>2 km 跨度，疑似错误)返回 None。"""
    if g["type"] == "Polygon": rings = [g["coordinates"][0]]
    elif g["type"] == "MultiPolygon": rings = [pl[0] for pl in g["coordinates"]]
    elif g["type"] == "LineString" and len(g["coordinates"]) >= 4 and g["coordinates"][0] == g["coordinates"][-1]:
        rings = [g["coordinates"]]  # osmium export 可能把闭合的 amenity=parking 路径导出为闭合线而不是面
    else: return None
    def area(r): return abs(sum(a[0] * b[1] - b[0] * a[1] for a, b in zip(r, r[1:] + r[:1]))) / 2
    r = max(rings, key=area)
    pts = [[round(c[0], 5), round(c[1], 5)] for c in r[:-1] if len(c) >= 2] if r and r[0] == r[-1] else [[round(c[0], 5), round(c[1], 5)] for c in r]
    if len(pts) > 3: pts = simplify(pts + [pts[0]])[:-1]
    if len(pts) < 3: return None
    xs, ys = [p[0] for p in pts], [p[1] for p in pts]
    if (max(xs) - min(xs)) * 73000 > 2000 or (max(ys) - min(ys)) * 111000 > 2000: return None
    return pts

def side_info(t):
    """返回 (停车的侧, 类型集合, 收费状态集合, 条件集合)；全部为 no 时返回 None。"""
    sides, kinds, fees, conds = [], set(), set(), set()
    for s in SIDES:
        v = t.get(f"parking:{s}") or t.get(f"parking:lane:{s}")
        if not v or v in NO: continue
        sides.append(s)
        kinds.add(v)
        f = t.get(f"parking:{s}:fee") or t.get(f"parking:fee:{s}")
        if f in FEE: fees.add(FEE[f])
        c = t.get(f"parking:condition:{s}")
        if c in COND: conds.add(COND[c])
        elif c in NO: sides.pop(); kinds.discard(v)
    return (sides, kinds, fees, conds) if sides else None

def feature(f):
    t, g = f.get("properties") or {}, f.get("geometry")
    if not g: return None
    oid = str(f.get("id") or "")
    if oid[:1] in "nwr" and oid[1:].isdigit(): oid = {"n": "node", "w": "way", "r": "relation"}[oid[0]] + "/" + oid[1:]
    if "/" not in oid: return None
    d = {"id": "st-" + oid.replace("/", "-"), "a": t.get("name") or t.get("addr:street")}
    if t.get("amenity") == "parking":
        if t.get("parking") not in KERB or t.get("access") in ("private", "no"): return None
        la, lo = center(g)
        ring = outer_ring(g)
        if ring: d["pg"] = ring  # 面的外轮廓，前端放大后画多边形（lane/street_side 面只显示成一个点太不直观）
        d.update(p=t["parking"], k=t.get("capacity"), f=FEE.get(t.get("fee")), r=COND.get(t.get("parking:condition")))
    else:
        info = side_info(t)
        if not info or g["type"] != "LineString": return None
        la, lo = line_mid(g["coordinates"])
        sides, kinds, fees, conds = info
        line = simplify([[round(c[0], 5), round(c[1], 5)] for c in g["coordinates"]])
        d["g"] = line  # 路段形状，前端放大后画线
        d["l"] = round(length_m(line))
        d.update(p="/".join(sorted(kinds)), s="+".join(sides), k=t.get("capacity") or t.get("parking:capacity:both"),
                 f=fees.pop() if len(fees) == 1 else None, r=conds.pop() if len(conds) == 1 else None)
    if not (BBOX[0] <= la <= BBOX[1] and BBOX[2] <= lo <= BBOX[3]): return None
    d.update(y=round(la, 5), x=round(lo, 5), d=os.environ.get("OSM_DATE", ""))
    if d.get("f") is None and d.get("r") in ("paid", "free"): d["f"] = d["r"]
    if str(d.get("k")).isdigit(): d["k"] = int(d["k"])
    else: d.pop("k", None)
    return {k: v for k, v in d.items() if v not in ("", None)}

SKIP_HW = {"footway", "path", "steps", "cycleway", "track", "bridleway", "corridor", "platform", "proposed", "construction", "pedestrian_area"}
NAME_DIST = 20  # 米：街道名取 20 m 内最近的有名字的道路

def seg_dist(px, py, ax, ay, bx, by):
    """点到线段的距离（米，本地平面近似）"""
    dx, dy = (bx - ax) * 73000, (by - ay) * 111000
    qx, qy = (px - ax) * 73000, (py - ay) * 111000
    n = dx * dx + dy * dy
    t = max(0, min(1, (qx * dx + qy * dy) / n)) if n else 0
    return math.hypot(qx - t * dx, qy - t * dy)

def add_street_names(feats, roads_path):
    """给没有街道名(a)的记录（多为 street_side 面/点）补名：流式读取道路 geojsonseq，只处理记录附近的格子。
    只在数据生成时做；找不到 20 m 内的有名道路就保持无名。"""
    G = 2000  # 格子约 55 m × 37 m
    grid = defaultdict(list)
    need = [f for f in feats if not f.get("a")]
    for f in need:
        pts = [(f["x"], f["y"])] + [tuple(p) for p in (f.get("pg") or [])] + [tuple(p) for p in (f.get("g") or [])]
        for x, y in pts: grid[(math.floor(x * G), math.floor(y * G))].append((id(f), x, y))
    best = {}  # id(f) -> (dist, name)
    by_id = {id(f): f for f in need}
    with open(roads_path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip("\x1e \n\r\t")
            if not line: continue
            try: r = json.loads(line)
            except ValueError: continue
            t, g = r.get("properties") or {}, r.get("geometry") or {}
            name = t.get("name")
            if not name or g.get("type") != "LineString" or t.get("highway") in SKIP_HW: continue
            c = g["coordinates"]
            for a, b in zip(c, c[1:]):
                x0, x1 = sorted((a[0], b[0])); y0, y1 = sorted((a[1], b[1]))
                for cx in range(math.floor((x0 - 0.0004) * G), math.floor((x1 + 0.0004) * G) + 1):
                    for cy in range(math.floor((y0 - 0.0003) * G), math.floor((y1 + 0.0003) * G) + 1):
                        for fid, px, py in grid.get((cx, cy), ()):
                            d = seg_dist(px, py, a[0], a[1], b[0], b[1])
                            if d <= NAME_DIST and d < best.get(fid, (1e9,))[0]: best[fid] = (d, name)
    for fid, (_, name) in best.items(): by_id[fid]["a"] = name
    return len(best), len(need)

def main(path, roads=None):
    feats = [x for x in (feature(f) for f in json.load(open(path, encoding="utf-8"))["features"]) if x]
    if roads:
        n, total = add_street_names(feats, roads)
        print(f"street names: {n}/{total} 条无名记录补上了街道名")
    d = os.path.join(OUT, "street")
    shutil.rmtree(d, ignore_errors=True); os.makedirs(d)
    cells = defaultdict(list)
    for f in feats: cells[f"{math.floor(f['x'] / CELL)}_{math.floor(f['y'] / CELL)}"].append(f)
    for c, fs in cells.items():
        json.dump(fs, open(os.path.join(d, c + ".json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    ip = os.path.join(OUT, "index.json")
    idx = json.load(open(ip))
    idx["layers"]["street"] = {"count": len(feats), "cells": sorted(cells), "cell": CELL}
    json.dump(idx, open(ip, "w"), separators=(",", ":"))
    print("street:", len(feats), "features,", len(cells), "cells")

if __name__ == "__main__":
    main(sys.argv[1], sys.argv[2] if len(sys.argv) > 2 else None)
