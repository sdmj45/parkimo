#!/usr/bin/env python3
"""在 places.json 上追加：IDFM Parking Relais、国家停车场库 BNLS、Saemes、Indigo（均限法兰西岛大区外包框）。
去重：与已有停车场 80 m 内视为同一处，保留先入库的（巴黎开放数据 > BNLS > Saemes > Indigo）。
幂等：先删除 pr-/bnls-/saemes-/indigo- 前缀再追加。用法: python3 -I scripts/add_idf_places.py"""
import csv, io, json, math, os, time, urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
F = os.path.join(ROOT, "web/src/lib/data/places.json")
PR = "https://data.iledefrance-mobilites.fr/api/explore/v2.1/catalog/datasets/parking_relais_idf/exports/json"
INDIGO = "https://www.data.gouv.fr/api/1/datasets/r/c87a5804-ed47-4ffb-8d96-9ce3b559e699"
BNLS = "https://transport.data.gouv.fr/resources/78899/download"  # 国家停车场库（分号 CSV，utf-8）
SAEMES = "https://www.data.gouv.fr/api/1/datasets/r/59044c4a-54fb-4617-b752-532303180d25"  # 同 BNLS 格式（latin-1）
IDF_DEPTS = ("75", "77", "78", "91", "92", "93", "94", "95")
BBOX = (48.10, 49.25, 1.40, 3.56)  # 法兰西岛大区粗略外包框（lat 下/上, lon 左/右）；与 web/src/lib/config.ts 保持一致

def get(url, tries=10, fmt="json"):
    import subprocess
    # 代理常断线：可用 CACHE_DIR 环境变量指向预先下载的 bnls.csv / saemes.csv / indigo.json / pr.json
    local = {BNLS: "bnls.csv", SAEMES: "saemes.csv", INDIGO: "indigo.json", PR: "pr.json"}.get(url)
    cache = os.environ.get("CACHE_DIR")
    for i in range(tries):
        if cache and local and os.path.exists(os.path.join(cache, local)):
            raw = open(os.path.join(cache, local), "rb").read()
        else:
            raw = subprocess.run(["curl", "-sL", "-m", "90", "--compressed", url], capture_output=True).stdout
        try:
            if fmt == "json": return json.loads(raw)
            for enc in ("utf-8", "latin-1"):
                try: txt = raw.decode(enc); break
                except UnicodeDecodeError: pass
            rows = list(csv.DictReader(io.StringIO(txt), delimiter=";"))
            if rows and "insee" in rows[0]: return rows
        except Exception:
            pass
        time.sleep(2 + i)
    raise SystemExit("下载失败: " + url)

def dist_m(a, b, c, d):
    return math.hypot((a - c) * 111000, (b - d) * 73000)

places = [p for p in json.load(open(F, encoding="utf-8")) if not p["id"].startswith(("pr-", "bnls-", "saemes-", "indigo-"))]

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

def num(v):
    try: return float(v)
    except (TypeError, ValueError): return None

def add_bnls(rows, prefix, label):
    """BNLS 格式（国家库 / Saemes）。无价格的字段留空，不猜测。"""
    n = 0
    for x in rows:
        if (x.get("insee") or "")[:2] not in IDF_DEPTS: continue
        lat, lon = num(x.get("Ylat")), num(x.get("Xlong"))
        if lat is None or lon is None or not (BBOX[0] <= lat <= BBOX[1] and BBOX[2] <= lon <= BBOX[3]): continue
        if any(dist_m(lat, lon, p["lat"], p["lon"]) < 80 for p in garages): continue
        addr = (x.get("adresse") or "").strip()
        parts = [s.strip() for s in addr.split(".") if s.strip()]
        commune = parts[-1].title() if len(parts) >= 2 and not parts[-1].isdigit() else None
        rate = {k: num(x.get(k)) for k in ("tarif_1h", "tarif_2h", "tarif_24h") if num(x.get(k)) is not None}
        free = x.get("gratuit") == "1"
        usage = (x.get("type_usagers") or "").strip() or None
        url = (x.get("url") or "").strip()
        p = {
            "id": f"{prefix}-{x['id']}", "name": (x.get("nom") or "").strip().title(), "type": "garage", "lat": lat, "lon": lon,
            "address": addr or None, "commune": commune, "dept": x["insee"][:2], "spaces": int(num(x.get("nb_places")) or 0) or None,
            "operator": None, "fee": "free" if free else "paid" if rate else "unknown", "rate": rate, "hours": None,
            "usage": usage, "confidence": "medium", "sources": [u for u in (url, label) if u],
            "checked": "2026-11-28", "geo": "source", "notes": "Licence ODbL (PAN)" if prefix == "bnls" else "Saemes / BNLS",
        }
        places.append(p); garages.append(p); n += 1
    return n

nb = add_bnls(get(BNLS, fmt="csv"), "bnls", "https://transport.data.gouv.fr/datasets/base-nationale-des-lieux-de-stationnement")
ns = add_bnls(get(SAEMES, fmt="csv"), "saemes", "https://transport.data.gouv.fr/datasets/parkings-saemes")
n = 0
for x in get(INDIGO)["places"]:
    lat, lon = x["indicativePointLocation"]["coordinates"]
    if not (BBOX[0] <= lat <= BBOX[1] and BBOX[2] <= lon <= BBOX[3]): continue
    if any(dist_m(lat, lon, p["lat"], p["lon"]) < 80 for p in places if p["type"] in ("garage", "park_ride")): continue  # 已有更详细的来源，避免重复
    sp = x.get("characteristics", {}).get("spacesTotal") or None
    places.append({
        "id": f"indigo-{x['id']}", "name": "Indigo " + x["name"][0]["string"].title(), "type": "garage", "lat": lat, "lon": lon,
        "address": None, "commune": None, "dept": None, "spaces": sp, "operator": "Indigo", "fee": "unknown",
        "hours": None, "confidence": "low", "sources": [INDIGO],
        "checked": "2026-11-28", "geo": "source", "notes": "Indigo 开放数据无价格与地址；价格待核实",
    })
    n += 1
    garages.append(places[-1])

json.dump(places, open(F, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(places), "places; BNLS 新增", nb, "Saemes 新增", ns, "Indigo 新增", n)
