#!/usr/bin/env python3
"""合并大区内城市/省级开放数据（Licence Ouverte）：
  1) GPSO「Parkings」数据集 → places.json（前缀 gpso-），与已有停车场 80 m 内去重
  2) Rueil-Malmaison「stationnement en ouvrage et sur voirie」→ 只取地下/立体停车场（前缀 rueil-）
  3) GPSO「zones-de-stationnement」→ street_rules.json（Boulogne、Issy、Vanves、Chaville、Sèvres、Meudon、Ville-d'Avray、Marnes-la-Coquette）
幂等。用法: [CACHE_DIR=目录] python3 -I scripts/add_idf_opendata.py
数据来源：data.seineouest.fr（GPSO）、opendata.hauts-de-seine.fr（Rueil-Malmaison），Licence Ouverte v2.0。"""
import json, math, os, subprocess, time, collections

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
PLACES = os.path.join(ROOT, "web/src/lib/data/places.json")
RULES = os.path.join(ROOT, "web/src/lib/data/street_rules.json")
U = {
    "gpso_parkings.json": "https://data.seineouest.fr/api/explore/v2.1/catalog/datasets/parkings/exports/json",
    "gpso_zones.json": "https://data.seineouest.fr/api/explore/v2.1/catalog/datasets/zones-de-stationnement/exports/json",
    "hds_rueil.json": "https://opendata.hauts-de-seine.fr/api/explore/v2.1/catalog/datasets/fr-219200631-stationnement-en-ouvrage-et-sur-voirie/exports/json",
}
SRC_PAGE = {
    "gpso_parkings.json": "https://data.seineouest.fr/explore/dataset/parkings/",
    "gpso_zones.json": "https://data.seineouest.fr/explore/dataset/zones-de-stationnement/",
    "hds_rueil.json": "https://opendata.hauts-de-seine.fr/explore/dataset/fr-219200631-stationnement-en-ouvrage-et-sur-voirie/",
}
TODAY = "2026-11-28"

def get(name, tries=10):
    cache = os.environ.get("CACHE_DIR")
    if cache and os.path.exists(os.path.join(cache, name)):
        return json.load(open(os.path.join(cache, name), encoding="utf-8"))
    for i in range(tries):
        raw = subprocess.run(["curl", "-sL", "-m", "90", "--compressed", U[name]], capture_output=True).stdout
        try: return json.loads(raw)
        except Exception: time.sleep(2 + i)
    raise SystemExit("下载失败: " + U[name])

def dist_m(a, b, c, d): return math.hypot((a - c) * 111000, (b - d) * 73000)
def title(s): return (s or "").strip().title().replace("D'Avray", "d'Avray").replace("-D", "-d") if False else (s or "").strip().title()

# ---- 地点 ----
places = [p for p in json.load(open(PLACES, encoding="utf-8")) if not p["id"].startswith(("gpso-", "rueil-"))]
garages = [p for p in places if p["type"] == "garage"]
na = 0
def add(p):
    global na
    if any(dist_m(p["lat"], p["lon"], q["lat"], q["lon"]) < 80 for q in garages): return
    places.append(p); garages.append(p); na += 1

for x in get("gpso_parkings.json"):
    g = x.get("geo_point_2d")
    if not g: continue
    free = x.get("gratuit") == "VRAI"
    paid = str(x.get("gratuit") or "").startswith("FAUX")
    spaces = x.get("nb_pl_vl") or x.get("nb_pl_total")
    add({
        "id": f"gpso-{x['id_parking']}", "name": (x.get("nom_parking") or "").strip(), "type": "garage", "lat": g["lat"], "lon": g["lon"],
        "address": (x.get("adresse") or "").replace(", ", ", ").strip() or None, "commune": (x.get("commune") or "").title().replace("D'Avray", "d'Avray"),
        "dept": (x.get("code_insee") or "")[:2], "spaces": int(spaces) if spaces else None, "operator": x.get("gestionnaire"),
        "fee": "free" if free else "paid" if paid else "unknown", "rate": {}, "hours": x.get("horaire_visit"),
        "usage": x.get("type_usager"), "confidence": "high",
        "sources": [u for u in (x.get("lien_url"), SRC_PAGE["gpso_parkings.json"]) if u], "checked": TODAY, "geo": "source",
        "notes": f"GPSO open data (Licence Ouverte){'; PMR: ' + str(x['nb_pl_pmr']) if x.get('nb_pl_pmr') else ''}; prix non fournis par le jeu de données",
    })

for x in get("hds_rueil.json"):
    t = x.get("type_parking") or ""
    g = x.get("geo_point_2d")
    if not g or not t.startswith(("souterrain", "silo")): continue
    addr = " ".join(str(v) for v in (x.get("num_voie_2"), x.get("nom_voie")) if v)
    add({
        "id": f"rueil-{x['objectid']}", "name": (x.get("nom") or "").strip() or "Parking souterrain", "type": "garage", "lat": g["lat"], "lon": g["lon"],
        "address": f"{addr}, Rueil-Malmaison" if addr else None, "commune": "Rueil-Malmaison", "dept": "92", "spaces": None, "operator": None,
        "fee": "free" if "gratuit" in t else "paid" if "payant" in t else "unknown", "rate": {}, "hours": None, "usage": None,
        "confidence": "medium", "sources": [SRC_PAGE["hds_rueil.json"]], "checked": TODAY, "geo": "source",
        "notes": f"Rueil-Malmaison open data (Licence Ouverte) : « {t} »",
    })
json.dump(places, open(PLACES, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print("places", len(places), "新增", na)

# ---- 路边规则 ----
NAMES = {"BOULOGNE-BILLANCOURT": "Boulogne-Billancourt", "ISSY-LES-MOULINEAUX": "Issy-les-Moulineaux", "VANVES": "Vanves", "CHAVILLE": "Chaville",
         "SEVRES": "Sèvres", "MEUDON": "Meudon", "VILLE D'AVRAY": "Ville-d'Avray", "MARNES-LA-COQUETTE": "Marnes-la-Coquette"}
DAYS = {"Lundi": "lundi", "Mardi": "mardi", "Samedi": "samedi", "Dimanche": "dimanche"}
by = collections.defaultdict(lambda: collections.defaultdict(set))
docs = collections.defaultdict(set); salon = set()
for z in get("gpso_zones.json"):
    c = z["commune"]
    if c not in NAMES: continue
    if z.get("url_doc"): docs[c].add(z["url_doc"])
    if z.get("period_supp"): salon.add(c)
    h = lambda v: float(v.replace("h30", ".5").replace("h", "")) if v else None
    if z["heure_deb"] and z["heure_fin"]:
        gd, gf = h(z["heure_deb_grat"]), h(z["heure_fin_grat"])
        lunch = f" (gratuit de {z['heure_deb_grat']} à {z['heure_fin_grat']})" if gd is not None and gf is not None and gd < gf else ""  # 忽略"19h30→9h"这类夜间反向区间
        key = f"{z['type_sta']} — {z['type_zone']} ({z['code_zone'].split('_')[-1]}) : {DAYS.get(z['jour_deb'], z['jour_deb'])} au {DAYS.get(z['jour_fin'], z['jour_fin'])} {z['heure_deb']}–{z['heure_fin']}{lunch}, durée max {z['duree_max']}"
        by[c][z["code_zone"]].add(key)
rules = [r for r in json.load(open(RULES, encoding="utf-8")) if not r["id"].startswith("gpso-")]
for c, zones in by.items():
    lines = []
    for code, ks in sorted(zones.items()):
        ks = sorted(ks)
        lines.append(ks[0] if len(ks) == 1 else " ; ".join(ks))
    note = "Zones (données ouvertes GPSO) : " + " ; ".join(lines) + "."
    if c in salon: note += " Payant aussi le dimanche (jours fériés compris) en cas de Grand Salon, dans les zones concernées."
    note += " Le jeu de données ne précise ni les tarifs, ni les jours fériés, ni le mois d'août : se référer au guide de la ville et à la signalisation."
    rules.append({"id": f"gpso-{NAMES[c].lower().replace(' ', '-')}", "scope": NAMES[c], "label": f"Stationnement sur voirie à {NAMES[c]}", "note": note,
                  "sources": sorted(docs[c]) + [SRC_PAGE["gpso_zones.json"]], "checked": TODAY, "confidence": "high"})
json.dump(rules, open(RULES, "w", encoding="utf-8"), ensure_ascii=False, indent=2)
print("rules", len(rules))
