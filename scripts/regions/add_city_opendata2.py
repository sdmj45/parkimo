#!/usr/bin/env python3
"""合并 Rennes（data.rennesmetropole.fr，ODbL）与 Bordeaux（opendata.bordeaux-metropole.fr，Licence Ouverte）的停车场/P+R 到 places.json。
前缀 rns-/bdx-；与已有停车场 80 m 内去重；幂等。只写数据里有的字段。
Rennes：export-api-parking-citedia（10 个收费停车场，含价格/车位数/营业时间）+ parkings（只取公有的地下/立体/平台停车场与 P+R，车位>=30；路边点位不收）。
Bordeaux：st_park_p（Parking hors voirie，含坐标、价格、车位数）；"仅限订户"的不收。无需地理编码。
用法: [CACHE_DIR=目录] python3 -I scripts/regions/add_city_opendata2.py
Grenoble：data.metropolegrenoble.fr 被代理拦截，且数据集只有路边分区面，未采。"""
import json, math, os, subprocess, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
F = os.path.join(ROOT, "web/src/lib/data/places.json")
TODAY = "2026-11-29"
RNS, BDX = "data.rennesmetropole.fr", "opendata.bordeaux-metropole.fr"
ODS = lambda host, ds: f"https://{host}/api/explore/v2.1/catalog/datasets/{ds}/exports/json"
PAGE = lambda host, ds: f"https://{host}/explore/dataset/{ds}/"

def get(host, ds, tries=8):
    cache = os.environ.get("CACHE_DIR")
    fn = os.path.join(cache or "", f"{host}__{ds}.json")
    if cache and os.path.exists(fn): return json.load(open(fn, encoding="utf-8"))
    for i in range(tries):
        raw = subprocess.run(["curl", "-sL", "-m", "90", "--compressed", "-A", "Mozilla/5.0 (compatible; parking-research)", ODS(host, ds)], capture_output=True).stdout
        try: return json.loads(raw)
        except Exception: time.sleep(2 + i)
    raise SystemExit("下载失败: " + host + " " + ds)

def dist_m(a, b, c, d): return math.hypot((a - c) * 111000, (b - d) * 73000)
def num(v):
    try: return float(v)
    except (TypeError, ValueError): return None

PREFIX = ("rns-", "bdx-")
places = [p for p in json.load(open(F, encoding="utf-8")) if not p["id"].startswith(PREFIX)]
garages = [p for p in places if p["type"] in ("garage", "park_ride")]
added = {"rns": 0, "bdx": 0}

def add(pre, p):
    if any(dist_m(p["lat"], p["lon"], q["lat"], q["lon"]) < 80 for q in garages): return
    base = {"address": None, "commune": None, "dept": None, "spaces": None, "operator": None, "fee": "unknown", "rate": {}, "hours": None,
            "usage": None, "confidence": "medium", "checked": TODAY, "geo": "source"}
    base.update(p); places.append(base); garages.append(base); added[pre] += 1

# Rennes：Citédia 收费停车场（实时 API 导出，含价格）
for x in get(RNS, "export-api-parking-citedia"):
    g = x.get("geo") or {}
    if not g.get("lat") or x.get("status") not in (None, "OUVERT"): continue
    rate = {k: num(x.get(s)) for k, s in (("tarif_1h", "tarif_1h"), ("tarif_2h", "tarif_2h")) if num(x.get(s)) is not None}
    hrs = (x.get("orgahoraires") or "")
    h24 = hrs.count("24h/24h") == 7
    add("rns", {"id": f"rns-cit-{x['id']}", "name": ("Parking " + x["key"]).strip(), "type": "garage", "lat": g["lat"], "lon": g["lon"], "commune": "Rennes", "dept": "35",
        "spaces": int(x["max"]) if x.get("max") else None, "operator": "Citédia", "fee": "paid" if rate else "unknown", "rate": rate,
        "hours": "24h/24, 7j/7" if h24 else (hrs or None), "confidence": "high",
        "sources": [PAGE(RNS, "export-api-parking-citedia")], "notes": "Rennes Métropole open data (ODbL) ; tarifs horaires, libres en temps réel non utilisés"})

# Rennes：参考库 parkings（只取公有的地下/立体/平台与 P+R）
for x in get(RNS, "parkings"):
    g = x.get("geo_point_2d") or {}
    n = x.get("nb_pl_total") or 0
    if not g.get("lat") or x.get("etat") != "Existant" or "Public" not in (x.get("domaine") or ""): continue
    if x.get("type") == "Parking sur voirie" and x.get("usage") != "Parc relais": continue
    if n < 30 and x.get("usage") != "Parc relais": continue
    pr = x.get("usage") == "Parc relais"
    fee = {"Oui": "paid", "Non": "free"}.get(x.get("payant"), "unknown")
    add("rns", {"id": f"rns-{x['id_parking']}", "name": (x.get("nom") or ("P+R " if pr else "Parking ") + (x.get("nom_voie") or "")).strip(), "type": "park_ride" if pr else "garage",
        "lat": g["lat"], "lon": g["lon"], "address": x.get("nom_voie"), "commune": x.get("nom_commune"), "dept": str(x.get("code_insee") or "")[:2] or "35",
        "spaces": int(n) if n else None, "operator": x.get("gestionnaire"), "fee": fee, "confidence": "medium",
        "sources": [PAGE(RNS, "parkings")], "notes": f"Rennes Métropole open data (ODbL) : {x.get('type')}"})

# Bordeaux：Parking hors voirie
for x in get(BDX, "st_park_p"):
    g = x.get("geo_point_2d") or {}
    if not g.get("lat") or x.get("ta_type") == "PAYANT_RESERVE_ABONNES" or x.get("etat") in ("FERME",): continue
    pr = x.get("ta_type") == "PAYANT_TARIF_PARC_RELAIS"
    rate = {}
    for k, s in (("tarif_1h", "th_heur"), ("tarif_2h", "th_2"), ("tarif_24h", "th_24")):
        if num(x.get(s)) is not None: rate[k] = num(x[s])
    if pr and num(x.get("ta_ntitul")) is not None: rate = {"tarif_24h": num(x["ta_ntitul"])}
    if rate and all(v == 0 for v in rate.values()): rate = {}; zero = True
    else: zero = False
    fee = "free" if x.get("ta_type") == "GRATUIT" or zero else "paid" if rate else "unknown"
    tot = x.get("np_total") or x.get("np_global")
    add("bdx", {"id": f"bdx-{x['ident']}", "name": (("P+R " if pr and "relais" not in (x.get("nom") or "").lower() else "") + (x.get("nom") or "").strip()), "type": "park_ride" if pr else "garage",
        "lat": g["lat"], "lon": g["lon"], "address": x.get("adresse"), "commune": None, "dept": "33", "spaces": int(tot) if tot else None, "operator": x.get("exploit"), "fee": fee, "rate": rate,
        "sources": [u for u in (x.get("url"), PAGE(BDX, "st_park_p")) if u],
        "notes": "Bordeaux Métropole open data (Licence Ouverte)" + (" ; P+R : tarif journalier non-titulaire TBC" if pr else " ; tarifs de référence, vérifier sur place")})

json.dump(places, open(F, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(places), "places; 新增", added)
