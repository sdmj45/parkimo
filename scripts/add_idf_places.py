#!/usr/bin/env python3
"""在 places.json 上追加：IDFM Parking Relais（全大区）和 Indigo（限巴黎+Val-de-Marne 外包框）。
幂等：先删除 pr-/indigo- 前缀再追加。用法: python3 -I scripts/add_idf_places.py"""
import json, math, os, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F = os.path.join(ROOT, "web/src/lib/data/places.json")
PR = "https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/parking_relais_idf/exports/json"
INDIGO = "https://www.data.gouv.fr/api/1/datasets/r/c87a5804-ed47-4ffb-8d96-9ce3b559e699"
BBOX = (48.69, 48.91, 2.22, 2.62)  # 巴黎 + Val-de-Marne 的粗略外包框（lat 下/上, lon 左/右）

def get(url, tries=10):
    for i in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=90) as r:
                return json.load(r)
        except Exception:
            time.sleep(2 + i)
    raise SystemExit("下载失败: " + url)

def dist_m(a, b, c, d):
    return math.hypot((a - c) * 111000, (b - d) * 73000)

places = [p for p in json.load(open(F, encoding="utf-8")) if not p["id"].startswith(("pr-", "indigo-"))]

for x in get(PR):
    g = x.get("geo_point_2d")
    if not g or x.get("etat_pr") not in (None, "MES"): continue
    tt = x.get("tarif_type")
    places.append({
        "id": f"pr-{x['id_pr']}", "name": f"P+R {x['nom_pr'].title()}", "type": "park_ride", "lat": g["lat"], "lon": g["lon"],
        "address": x.get("adresses"), "commune": x.get("nom_com"), "dept": (x.get("dpt") or "")[:2],
        "spaces": x.get("pl_pr"), "operator": x.get("exploit_pr"),
        "fee": "paid" if tt == "Payant" else "conditional" if tt else "unknown",
        "freeRule": f"Type de tarif (IDFM) : {tt}" if tt else None, "hours": None, "confidence": "medium",
        "sources": [u for u in (x.get("url_en_sav"), "https://data.iledefrance-mobilites.fr/explore/dataset/parking_relais_idf/") if u],
        "checked": "2026-11-28", "geo": "source", "notes": "Licence Ouverte v2.0 (IDFM)",
    })

garages = [p for p in places if p["type"] == "garage"]
n = 0
for x in get(INDIGO)["places"]:
    lat, lon = x["indicativePointLocation"]["coordinates"]
    if not (BBOX[0] <= lat <= BBOX[1] and BBOX[2] <= lon <= BBOX[3]): continue
    if any(dist_m(lat, lon, p["lat"], p["lon"]) < 80 for p in garages): continue  # 已有巴黎开放数据，避免重复
    sp = x.get("characteristics", {}).get("spacesTotal") or None
    places.append({
        "id": f"indigo-{x['id']}", "name": "Indigo " + x["name"][0]["string"].title(), "type": "garage", "lat": lat, "lon": lon,
        "address": None, "commune": None, "dept": None, "spaces": sp, "operator": "Indigo", "fee": "unknown",
        "hours": None, "confidence": "low", "sources": [INDIGO],
        "checked": "2026-11-28", "geo": "source", "notes": "Indigo 开放数据无价格与地址；价格待核实",
    })
    n += 1

json.dump(places, open(F, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(places), "places; Indigo 新增", n)
