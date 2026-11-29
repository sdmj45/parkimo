#!/usr/bin/env python3
"""places.json 去重：同一停车场在 OSM 与开放数据（或 OSM 内部）重复出现时合并。
用法: python3 -I scripts/dedupe_places.py [--in places.json] [--out places.json] [--dry-run]
规则：
  - 距离 <= NEAR_M（15 m）：视为同一个（定位误差内）；
  - 距离 <= FAR_M（60 m）：名称相似，或任一方名称为空/泛称（Parking 等）才合并；
  - 保留优先级：非 OSM > OSM；同级保留信息更全者；缺失字段从被合并方补齐，sources 取并集。
  - 只合并 type 相同或任一方为 other 的地点；用网格索引，全国规模也是近似线性。"""
import argparse, json, math, os, re, sys, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEFAULT = os.path.join(ROOT, "web/src/lib/data/places.json")
NEAR_M, FAR_M = 15.0, 60.0
GENERIC = {"", "parking", "parkings", "stationnement", "parking public", "parking prive", "car park", "garage"}
STOP = {"parking", "stationnement", "de", "du", "des", "la", "le", "les", "l", "d", "et", "public", "gare", "car", "park", "p", "r", "pr", "relais"}

def dist_m(lat1, lon1, lat2, lon2):
    dy = (lat1 - lat2) * 111320
    dx = (lon1 - lon2) * 111320 * math.cos(math.radians((lat1 + lat2) / 2))
    return math.hypot(dx, dy)

def norm(s):
    s = unicodedata.normalize("NFD", s or "").lower()
    s = "".join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z0-9]+", " ", s).strip()

def is_generic(name):
    return norm(name) in GENERIC

def name_similar(a, b):
    na, nb = norm(a), norm(b)
    if na == nb: return True
    ta, tb = set(na.split()) - STOP, set(nb.split()) - STOP
    if not ta or not tb: return False
    return len(ta & tb) / min(len(ta), len(tb)) >= 0.5

def is_osm(p): return str(p.get("id", "")).startswith("osm-")

def same_type(a, b): return a.get("type") == b.get("type") or "other" in (a.get("type"), b.get("type"))

def is_duplicate(a, b):
    if not same_type(a, b): return False
    d = dist_m(a["lat"], a["lon"], b["lat"], b["lon"])
    if d <= NEAR_M: return True
    if d > FAR_M: return False
    if is_generic(a.get("name")) or is_generic(b.get("name")): return True
    return name_similar(a.get("name"), b.get("name"))

def richness(p): return sum(1 for v in p.values() if v not in (None, "", []))

def merge(a, b):
    """a、b 重复：返回合并后的新对象（不修改入参）。"""
    keep, other = sorted([a, b], key=lambda p: (is_osm(p), -richness(p)))[0:2]
    out = dict(keep)
    for k, v in other.items():
        if k in ("id", "sources"): continue
        if out.get(k) in (None, "", []) or (k == "name" and is_generic(out.get(k))) or (k == "fee" and out.get(k) == "unknown"):
            if v not in (None, "", []) and not (k == "name" and is_generic(v)) and not (k == "fee" and v == "unknown"): out[k] = v
    out["sources"] = list(dict.fromkeys([*(keep.get("sources") or []), *(other.get("sources") or [])]))
    return out

def dedupe(places):
    """返回 (去重后列表, 合并次数)。顺序稳定：非 OSM 在前处理，使其成为保留方。"""
    order = sorted(range(len(places)), key=lambda i: (is_osm(places[i]), i))
    kept, grid, merged = [], {}, 0
    cell = FAR_M / 111320  # 约 60 m 的纬度度数；经度方向在法国更宽，取 3x3 邻格足够
    key = lambda p: (math.floor(p["lat"] / cell), math.floor(p["lon"] / (cell / 0.6)))
    for i in order:
        p = places[i]
        kx, ky = key(p)
        hit = None
        for dx in (-1, 0, 1):
            for dy in (-1, 0, 1):
                for j in grid.get((kx + dx, ky + dy), ()):
                    if is_duplicate(kept[j], p): hit = j; break
                if hit is not None: break
            if hit is not None: break
        if hit is None:
            grid.setdefault((kx, ky), []).append(len(kept)); kept.append(p)
        else:
            kept[hit] = merge(kept[hit], p); merged += 1
    return kept, merged

if __name__ == "__main__":
    ap = argparse.ArgumentParser()
    ap.add_argument("--in", dest="src", default=DEFAULT); ap.add_argument("--out", default=None); ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    data = json.load(open(a.src, encoding="utf-8"))
    res, n = dedupe(data)
    print(f"{len(data)} -> {len(res)} places（合并 {n} 对）")
    if not a.dry_run:
        json.dump(res, open(a.out or a.src, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
