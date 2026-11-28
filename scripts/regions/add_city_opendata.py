#!/usr/bin/env python3
"""合并法国大城市开放数据门户（Opendatasoft）里的停车场/P+R 到 places.json：
  Marseille（data.ampmetropole.fr）、Toulouse（data.toulouse-metropole.fr）、Nantes（data.nantesmetropole.fr）、
  Lyon（download.data.grandlyon.com，非 Opendatasoft：pvo_patrimoine_voirie.pvoparking 与运营商停车场 WFS）
前缀 mrs-/tls-/nan-/lyon-；与已有停车场 80 m 内去重；幂等。只写数据里有的字段，价格/收费不明则 fee=unknown。
用法: [CACHE_DIR=目录] python3 -I scripts/regions/add_city_opendata.py
其他城市（Lyon、Nice、Strasbourg、Bordeaux、Lille 等）的门户域名/接口不是 Opendatasoft v2.1 或本环境不可达，见 docs/data-sources.md。"""
import json, math, os, subprocess, time

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
F = os.path.join(ROOT, "web/src/lib/data/places.json")
TODAY = "2026-11-28"
ODS = lambda host, ds: f"https://{host}/api/explore/v2.1/catalog/datasets/{ds}/exports/json"
PAGE = lambda host, ds: f"https://{host}/explore/dataset/{ds}/"
MRS, TLS, NAN = "data.ampmetropole.fr", "data.toulouse-metropole.fr", "data.nantesmetropole.fr"
NP = "244400404_"

def get(host, ds, tries=8):
    cache = os.environ.get("CACHE_DIR")
    fn = os.path.join(cache or "", f"{host}__{ds}.json")
    if cache and os.path.exists(fn): return json.load(open(fn, encoding="utf-8"))
    for i in range(tries):
        raw = subprocess.run(["curl", "-sL", "-m", "90", "--compressed", "-A", "Mozilla/5.0 (compatible; parkimo-research)", ODS(host, ds)], capture_output=True).stdout
        try: return json.loads(raw)
        except Exception: time.sleep(2 + i)
    raise SystemExit("下载失败: " + host + " " + ds)

def dist_m(a, b, c, d): return math.hypot((a - c) * 111000, (b - d) * 73000)
def num(v):
    try: return float(v)
    except (TypeError, ValueError): return None
def norm(s): return (s or "").lower().replace("parking ", "").replace("–", "-").strip()

PREFIX = ("mrs-", "tls-", "nan-", "lyon-")
places = [p for p in json.load(open(F, encoding="utf-8")) if not p["id"].startswith(PREFIX)]
garages = [p for p in places if p["type"] in ("garage", "park_ride")]
added = {"mrs": 0, "tls": 0, "nan": 0, "lyon": 0}

def add(pre, p):
    if any(dist_m(p["lat"], p["lon"], q["lat"], q["lon"]) < 80 for q in garages): return
    base = {"address": None, "commune": None, "dept": None, "spaces": None, "operator": None, "fee": "unknown", "rate": {}, "hours": None,
            "usage": None, "confidence": "medium", "checked": TODAY, "geo": "source"}
    base.update(p); places.append(base); garages.append(base); added[pre] += 1

# Marseille：parking（公共停车场）+ parking-relais-localisant（P+R）；数据不含价格
for ds, typ in (("parking", "garage"), ("parking-relais-localisant", "park_ride")):
    for x in get(MRS, ds):
        g = x.get("geo_point_2d")
        if not g or x.get("statut") not in (None, "Public"): continue
        n = x.get("nb_place")
        add("mrs", {"id": f"mrs-{ds}-{x.get('objectid') or x['nom']}".replace(" ", "_"), "name": (x.get("nom") or "").strip(), "type": typ, "lat": g["lat"], "lon": g["lon"],
            "commune": x.get("commune"), "dept": (x.get("codeinsee") or "")[:2] or "13", "spaces": int(n) if n else None, "operator": x.get("exploitant"),
            "sources": [PAGE(MRS, ds)], "notes": "Métropole Aix-Marseille-Provence open data (Licence Ouverte) ; tarifs non fournis"})

# Toulouse：parcs-de-stationnement + parkings-relais（BNLS 格式，含价格和 gratuit 标志）
for ds, typ in (("parcs-de-stationnement", "garage"), ("parkings-relais", "park_ride")):
    for x in get(TLS, ds):
        g = x.get("geo_point_2d")
        if not g or x.get("public") not in (None, "T"): continue
        free = x.get("gratuit") == "T"
        rate = {k: num(x.get(k)) for k in ("tarif_1h", "tarif_2h", "tarif_24h") if num(x.get(k)) not in (None, 0.0)} if not free else {}
        add("tls", {"id": f"tls-{x['id']}", "name": (x.get("nom") or "").strip().title(), "type": typ, "lat": g["lat"], "lon": g["lon"], "address": x.get("adresse"),
            "commune": (x.get("commune") or "").title(), "dept": (x.get("insee") and str(x["insee"])[:2]) or "31", "spaces": int(num(x.get("nb_places")) or 0) or None,
            "operator": x.get("gestionnaire"), "fee": "free" if free else "paid" if x.get("gratuit") == "F" else "unknown", "rate": rate,
            "usage": x.get("type_usager"), "sources": [PAGE(TLS, ds)], "notes": "Toulouse Métropole open data (Licence Ouverte)"})

# Nantes：parkings-publics（含 Effia/NGE 等）+ parcs-relais；价格表按名称精确匹配
tarif = {norm(t["nom_parking"]): t for t in get(NAN, NP + "parkings-publics-parcs-relais-nantes-metropole-tarification-horaire")}
for ds, typ in (("parkings-publics-nantes", "garage"), ("parcs-relais-nantes-metropole", "park_ride")):
    for x in get(NAN, NP + ds):
        g = x.get("location") or {}
        if not g.get("lat"): continue
        info = (x.get("infos_complementaires") or "") + " " + (x.get("conditions_d_acces") or "")
        t = tarif.get(norm(x.get("nom_complet")))
        rate = {k: t[s] for k, s in (("tarif_1h", "1h"), ("tarif_2h", "2h")) if t and t.get(s) is not None}
        add("nan", {"id": f"nan-{x['idobj']}", "name": (x.get("nom_complet") or "").strip(), "type": typ, "lat": g["lat"], "lon": g["lon"],
            "address": ", ".join(v for v in (x.get("adresse"), x.get("code_postal"), x.get("commune")) if v) or None, "commune": x.get("commune"), "dept": "44",
            "spaces": x.get("capacite_voiture"), "operator": x.get("exploitant"), "fee": "paid" if "Payant" in info and typ == "garage" else "unknown", "rate": rate,
            "sources": [u for u in (x.get("site_web"), PAGE(NAN, NP + ds)) if u], "notes": "Nantes Métropole open data (Licence Ouverte)"})

# Lyon：运营商停车场（含价格）→ 再并入 pvoparking（Métropole 全部停车场/P+R/poche，含收费类型）
def getj(name, url, tries=8):
    cache = os.environ.get("CACHE_DIR")
    fn = os.path.join(cache or "", name)
    if cache and os.path.exists(fn): return json.load(open(fn, encoding="utf-8"))
    for i in range(tries):
        raw = subprocess.run(["curl", "-sL", "-m", "90", "--compressed", "-A", "Mozilla/5.0 (compatible; parkimo-research)", url], capture_output=True).stdout
        try: return json.loads(raw)
        except Exception: time.sleep(2 + i)
    raise SystemExit("下载失败: " + url)

LYON_OPS = "https://download.data.grandlyon.com/wfs/grandlyon?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature&typename=parkings-des-operateurs-de-stationnements-de-la-metropole-de-lyon&outputFormat=application/json;%20subtype=geojson&SRSNAME=EPSG:4326&startIndex=0&count=1000"
LYON_PVO = "https://download.data.grandlyon.com/ws/grandlyon/pvo_patrimoine_voirie.pvoparking/all.json?maxfeatures=-1&start=1"
LYON_PAGE = "https://data.grandlyon.com/portail/fr/jeux-de-donnees/"
for ft in getj("lyon__ops.json", LYON_OPS)["features"]:
    x, c = ft["properties"], ft["geometry"]["coordinates"]
    free = x.get("gratuit") is True
    rate = {k: num(x.get(k)) for k in ("tarif_1h", "tarif_2h", "tarif_24h") if num(x.get(k)) is not None}
    n = num(x.get("nb_places"))
    add("lyon", {"id": f"lyon-{x['id']}", "name": (x.get("nom") or "").strip(), "type": "garage", "lat": c[1], "lon": c[0], "address": x.get("adresse"),
        "dept": (x.get("insee") or "")[:2], "spaces": int(n) if n and n > 0 else None, "operator": x.get("gestionnaire"),
        "fee": "free" if free else "paid" if (x.get("gratuit") is False and rate) else "unknown", "rate": rate, "usage": x.get("type_usagers"),
        "sources": [u for u in (x.get("url"), LYON_PAGE + "parkings-des-operateurs-de-stationnements-de-la-metropole-de-lyon/info") if u],
        "notes": "Métropole de Lyon open data (Licence Ouverte)"})
REG = {"Gratuit": "free", "Payant": "paid", "Zone bleue": "conditional"}
for x in getj("lyon__pvoparking.json", LYON_PVO)["values"]:
    if x.get("avancement") != "Existant" or x.get("usage") == "Réservé abonnés" or x.get("typeparking") in ("Covoiturage spontané",): continue
    if x.get("lat") is None or x.get("lon") is None: continue
    t = x.get("typeparking") or ""
    cap = x.get("capacite")
    add("lyon", {"id": f"lyon-pvo-{x['gid']}", "name": ((x.get("nom") or "Parking") + (" (aire de covoiturage)" if "covoiturage" in t else "")).strip(), "type": "park_ride" if t.startswith("P+R") else "garage",
        "lat": x["lat"], "lon": x["lon"], "address": x.get("voieentree"), "commune": x.get("commune"), "dept": (x.get("insee") or "")[:2], "spaces": cap if cap else None,
        "operator": x.get("gestionnaire"), "fee": REG.get(x.get("reglementation"), "unknown"), "hours": x.get("fermeture"), "usage": x.get("usage"),
        "confidence": "medium", "sources": [LYON_PAGE + "pvo_patrimoine_voirie.pvoparking/info"],
        "notes": f"Métropole de Lyon open data (Licence Ouverte) : {t}" + (f" ; PMR {x['capacitepmr']}" if x.get("capacitepmr") else "")})

json.dump(places, open(F, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(places), "places; 新增", added)
