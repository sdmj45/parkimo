#!/usr/bin/env python3
"""生成统一格式的 places.json（Paris 停车场库 + 商超/商场）。用法: python3 -I scripts/build_places.py"""
import csv, json, time, urllib.parse, urllib.request, os, re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web/src/lib/data/places.json")

def get(url, tries=8):
    for i in range(tries):
        try:
            with urllib.request.urlopen(url, timeout=25) as r:
                return json.load(r)
        except Exception:
            time.sleep(1 + i)
    return None

# fee: free 免费 / conditional 有条件免费 / paid 收费 / unknown 未知
FEE = {}
for k in "grand-sud velizy2 parly2 belle-epine thiais-village rosny2 carre-senart val-d-europe".split(): FEE[k] = "free"
for k in "okabe creteil-soleil italie2 bercy2 val-fontenay aeroville gentilly-eglise gentilly-centre 4temps".split(): FEE[k] = "conditional"
CONF = {"高": "high", "中": "medium", "低": "low"}
TYPE = {"centre commercial": "mall", "超市": "supermarket", "市政停车场": "municipal"}

places = []
# 1) Paris 停车场库（开放数据，含坐标和价格）
base = "https://opendata.paris.fr/api/explore/v2.1/catalog/datasets/stationnement-en-ouvrage/records"
off = 0
while True:
    d = get(f"{base}?limit=100&offset={off}")
    if not d: raise SystemExit("opendata.paris.fr 请求失败")
    for r in d["results"]:
        if r.get("ylat") is None: continue
        paid = r.get("gratuit") == 0
        places.append({
            "id": "paris-" + r["id"], "name": r["nom"].title(), "type": "garage",
            "lat": r["ylat"], "lon": r["xlong"], "address": r.get("adresse"),
            "commune": "Paris " + str(r.get("arrdt") or ""), "dept": "75",
            "spaces": r.get("nb_places"), "operator": r.get("deleg"),
            "fee": "paid" if paid else "free",
            "rate": {k: r[k] for k in ("tarif_1h", "tarif_2h", "tarif_24h") if r.get(k) is not None},
            "hours": r.get("horaire_na"), "usage": r.get("type_usagers"),
            "confidence": "high", "sources": [r["url"] if str(r.get("url") or "").startswith("http") else "https://opendata.paris.fr/explore/dataset/stationnement-en-ouvrage/"],
            "checked": (r.get("mis_a_jour") or "")[:10], "geo": "source",
        })
    off += 100
    if off >= d["total_count"]: break

# 2) 商超/商场/市政停车场（人工调研 CSV，坐标用地址库地理编码）
skipped = []
for r in csv.DictReader(open(os.path.join(ROOT, "data/retail_parking.csv"), encoding="utf-8")):
    q = re.sub(r"[（(].*?[）)]", "", r["name"]) + " " + r["commune"].split("/")[0].replace("（待核实）", "")
    g = get("https://api-adresse.data.gouv.fr/search/?" + urllib.parse.urlencode({"q": q, "limit": 1}))
    f = g["features"][0] if g and g["features"] else None
    if not f or f["properties"]["score"] < 0.5 or f["properties"]["type"] == "municipality":
        skipped.append(r["id"]); continue
    lon, lat = f["geometry"]["coordinates"]
    places.append({
        "id": r["id"], "name": r["name"], "type": TYPE.get(r["type"], "other"),
        "lat": lat, "lon": lon, "address": f["properties"]["label"], "commune": r["commune"], "dept": r["dept"],
        "spaces": int(r["spaces"]) if r["spaces"].isdigit() else None, "operator": r["operator"],
        "fee": FEE.get(r["id"], "unknown"), "freeRule": r["free_rule"], "rateNote": r["paid_rate"] or None,
        "hours": r["hours"] or None, "confidence": CONF.get(r["confidence"][0], "low"),
        "sources": r["sources"].split("|"), "checked": r["checked"], "notes": "；".join(x for x in (r["notes"], ("车位数：" + r["spaces"]) if r["spaces"] and not r["spaces"].isdigit() else "") if x) or None,
        "geo": "geocoded-approx",
    })
    time.sleep(0.3)

os.makedirs(os.path.dirname(OUT), exist_ok=True)
json.dump(places, open(OUT, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
print(len(places), "places; 无法定位:", skipped)
