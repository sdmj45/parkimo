#!/usr/bin/env python3
"""把 OSM 停车场（GeoJSON，由 osmium export 生成）合并进 places.json。
用法: python3 -I scripts/add_osm_places.py parking.geojson [roads.geojsonseq]
  第二个参数（可选）是有名道路的 geojsonseq：没有名字/地址的停车场用 25 m 内最近的道路名当地址，列表里才能区分「停车场 · Rue X」。
幂等：先删除 osm- 前缀；与已有非 OSM 地点 60 m 内的视为重复，跳过（保留官方数据）。
OSM 数据 © OpenStreetMap contributors, ODbL。"""
import json, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from road_names import nearest

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F = os.path.join(ROOT, "web/src/lib/data/places.json")
SKIP_PARKING = {"street_side", "lane", "on_kerb", "half_on_kerb", "shoulder", "bicycle"}  # 路边/非汽车，路边规则另行处理
FEE = {"yes": "paid", "no": "free", "conditional": "conditional"}

def center(g):
    pts = []
    def walk(c):
        if c and isinstance(c[0], (int, float)): pts.append(c)
        else:
            for x in c: walk(x)
    walk(g["coordinates"])
    return sum(p[1] for p in pts) / len(pts), sum(p[0] for p in pts) / len(pts)

def dist_m(a, b, c, d):
    return math.hypot((a - c) * 111000, (b - d) * 73000 * 1.0)

places = [p for p in json.load(open(F, encoding="utf-8")) if not p["id"].startswith("osm-")]
existing = [(p["lat"], p["lon"]) for p in places]
added = 0
for f in json.load(open(sys.argv[1], encoding="utf-8"))["features"]:
    t = f.get("properties") or {}
    if t.get("amenity") != "parking" or t.get("access") in ("private", "no", "customers_only"): continue
    if t.get("parking") in SKIP_PARKING or not f.get("geometry"): continue
    lat, lon = center(f["geometry"])
    if any(dist_m(lat, lon, a, b) < 60 for a, b in existing): continue
    oid = str(f.get("id") or t.get("@id") or "")
    if oid[:1] in "nwr" and oid[1:].isdigit():  # osmium --add-unique-id=type_id 格式，如 w123
        oid = {"n": "node", "w": "way", "r": "relation"}[oid[0]] + "/" + oid[1:]
    if "/" not in oid: continue
    fee = FEE.get(t.get("fee"), "unknown")
    cap = t.get("capacity")
    places.append({
        "id": "osm-" + oid.replace("/", "-"), "name": t.get("name") or "Parking", "type": "garage" if t.get("parking") in ("multi-storey", "underground") else "other",
        "lat": round(lat, 6), "lon": round(lon, 6), "address": " ".join(x for x in (t.get("addr:housenumber"), t.get("addr:street")) if x) or None, "commune": t.get("addr:city"), "dept": None,
        "spaces": int(cap) if str(cap).isdigit() else None, "operator": t.get("operator"), "fee": fee,
        "rateNote": t.get("charge"), "hours": t.get("opening_hours"), "confidence": "medium" if t.get("fee") else "low",
        "sources": [f"https://www.openstreetmap.org/{oid}"],
        "checked": os.environ.get("OSM_DATE", ""), "geo": "source", "notes": "OSM (ODbL)",
    })
    places[-1] = {k: v for k, v in places[-1].items() if v is not None and v != ""}  # 去掉空字段，控制全国数据体积
    added += 1
if len(sys.argv) > 2 and os.path.exists(sys.argv[2]):
    idx = {i: [(p["lon"], p["lat"])] for i, p in enumerate(places) if p["id"].startswith("osm-") and not p.get("address") and p.get("name") in (None, "Parking")}
    named = nearest(idx, sys.argv[2], 25)
    for i, n in named.items(): places[i]["address"] = n
    print("道路名补地址:", len(named), "/", len(idx))
json.dump(places, open(F, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(places), "places; OSM 新增", added)
