#!/usr/bin/env python3
"""把市镇官方的路边停车分区并入"路边停车"图层（web/static/layers/street/），并生成推断层。
用法: python3 -I scripts/build_zone_streets.py [roads.geojsonseq]
  roads.geojsonseq = osmium 导出的有名道路（update-osm.yml 已生成；仅推断层需要）。
  ZONE_CACHE=<目录> 可指向预下载的文件（saemes.geojson / versailles.geojson / argenteuil.geojson / contour_<INSEE>.json）。
必须在 build_osm_street.py 之后运行（它会重建整个 street 目录）；本脚本可重复运行（先删掉自己上次写入的记录）。

数据源（均为市镇/运营商在 data.gouv.fr 登记的开放数据，详见 docs/data-sources.md 第 7 节）：
  saemes     Saemes「Zones de stationnement voirie」：Gentilly 19 个收费区（面），含时段、限时、价格
  versailles Versailles Grand Parc「Stationnement」：728 个街道面，ZONE_=PAYANT / GRATUIT（明确标注免费）
  argenteuil Argenteuil「Le stationnement payant à Argenteuil」：60 段收费街道（线），zone verte / rouge
推断层（只针对有"收费区范围面"且声明了市镇边界的市镇，目前只有 Gentilly）：
  市镇边界内、收费区面外 12 m 的居住类道路（residential / living_street / unclassified）→ 浅色虚线，
  卡片写明"收费区外，可能免费（待核实）"+ 依据。没有收费区范围数据的市镇不做推断（不确定就不猜）。"""
import json, math, os, re, sys, time, unicodedata, urllib.request, urllib.parse
from collections import defaultdict

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_osm_street import simplify, length_m, CELL

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web/static/layers")
SRC_IDS = ("saemes", "versailles", "argenteuil", "antony")  # 本脚本写入记录的 o 字段；重复运行时先清掉
DATE = os.environ.get("ZONE_DATE") or time.strftime("%Y-%m-%d", time.gmtime())
CACHE = os.environ.get("ZONE_CACHE")
UA = {"User-Agent": "parkimo-data/1.0 (open data import)"}
Q = "query?where=1%3D1&outFields=*&outSR=4326&f=geojson&resultRecordCount=2000"
URLS = {
    "saemes": "https://opendata.saemes.fr/api/explore/v2.1/catalog/datasets/zones-de-stationnement-voirie-saemes/exports/geojson",
    "versailles": "https://services2.arcgis.com/YECJCCLQCtaylXWh/arcgis/rest/services/Stationnement/FeatureServer/3/" + Q,
    "argenteuil": "https://services.arcgis.com/r0pok8eBaO080DqT/arcgis/rest/services/Le_stationnement_payant_%C3%A0_Argenteuil_vue/FeatureServer/0/" + Q,
}
# 推断层白名单：市镇名（数据里的 ville）→ INSEE。只有数据源给出完整"收费区范围面"的市镇才能列入。
INFER = {"saemes": {"Gentilly": "94037"}}
INFER_HW = {"residential", "living_street", "unclassified"}
BUFFER_M = 12  # 道路中心线离收费区面多远算"在区外"
MIN_RUN_M = 25  # 区外连续路段短于此丢弃（多为路口拐角）

def fetch(url, name):
    if CACHE and os.path.exists(os.path.join(CACHE, name)):
        return json.load(open(os.path.join(CACHE, name), encoding="utf-8"))
    for i in range(8):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=UA), timeout=90) as r:
                return json.loads(r.read().decode("utf-8"))
        except Exception as e:
            print(f"  retry {name}: {e}", file=sys.stderr); time.sleep(2 + i)
    raise SystemExit(f"download failed: {name}")

def parts(g):
    """Polygon / MultiPolygon → 外环列表（[[lon,lat],…]，不含重复的闭合点）"""
    if not g: return []
    pl = [g["coordinates"]] if g["type"] == "Polygon" else g["coordinates"] if g["type"] == "MultiPolygon" else []
    return [[(round(c[0], 5), round(c[1], 5)) for c in p[0][:-1]] for p in pl if p and len(p[0]) > 3]

def lines(g):
    if not g: return []
    ls = [g["coordinates"]] if g["type"] == "LineString" else g["coordinates"] if g["type"] == "MultiLineString" else []
    return [[[round(c[0], 5), round(c[1], 5)] for c in l] for l in ls if len(l) > 1]

def ring_center(r):
    return sum(p[1] for p in r) / len(r), sum(p[0] for p in r) / len(r)

def inside(x, y, ring):
    c = False
    j = len(ring) - 1
    for i in range(len(ring)):
        xi, yi = ring[i]; xj, yj = ring[j]
        if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi: c = not c
        j = i
    return c

def seg_dist(px, py, ax, ay, bx, by):
    dx, dy = (bx - ax) * 73000, (by - ay) * 111000
    qx, qy = (px - ax) * 73000, (py - ay) * 111000
    n = dx * dx + dy * dy
    t = max(0, min(1, (qx * dx + qy * dy) / n)) if n else 0
    return math.hypot(qx - t * dx, qy - t * dy)

class Zones:
    """一组收费区面：判断点是否在面内或离面边界 ≤ BUFFER_M"""
    def __init__(self, rings):
        pad_x, pad_y = BUFFER_M / 73000, BUFFER_M / 111000
        self.items = [(min(p[0] for p in r) - pad_x, max(p[0] for p in r) + pad_x, min(p[1] for p in r) - pad_y, max(p[1] for p in r) + pad_y, r) for r in rings]
    def near(self, x, y):
        for x0, x1, y0, y1, r in self.items:
            if not (x0 <= x <= x1 and y0 <= y <= y1): continue
            if inside(x, y, r): return True
            if any(seg_dist(x, y, a[0], a[1], b[0], b[1]) <= BUFFER_M for a, b in zip(r, r[1:] + r[:1])): return True
        return False

def dur(v):
    """'0001-01-01T02:00:00+00:00' → '2 h'"""
    try: h, m = int(v[11:13]), int(v[14:16])
    except (TypeError, ValueError): return None
    return f"{h} h" + (f" {m:02d}" if m else "") if h else f"{m} min"

def price_s(v):
    return (f"{v:.2f} €" if isinstance(v, (int, float)) else str(v)).replace(".", ",")

def saemes_text(p):
    bits = []
    if p.get("jours_et_horaires_payants"): bits.append("Payant : " + p["jours_et_horaires_payants"].strip())
    d = dur(p.get("duree_de_stationnement_maximale"))
    if d: bits.append(f"max {d}")
    if p.get("gratuite"): bits.append(p["gratuite"])
    price = [f"{lab} {price_s(p[k])}" for k, lab in (("horaire_vl_15mn_15_min", "15 min"), ("horaire_vl_20mn_20_min", "20 min"), ("horaire_vl_1h00_1_hr", "1 h"), ("horaire_vl_2h00_2_hr", "2 h"), ("horaire_vl_3h00_3_hr", "3 h"), ("horaire_vl_4h00_4_hr", "4 h"), ("horaire_vl_5h00_5_hr", "5 h")) if p.get(k)]
    if price: bits.append(", ".join(price))
    return " · ".join(bits)

def polygon_feats(src, feats, make, evidence):
    out, rings_by_ville = [], defaultdict(list)
    for n, f in enumerate(feats):
        p = f["properties"]
        for k, r in enumerate(parts(f["geometry"])):
            r = [tuple(c) for c in (simplify([list(c) for c in r + [r[0]]])[:-1] if len(r) > 3 else r)]
            if len(r) < 3: continue
            m = make(p)
            if not m: continue
            la, lo = ring_center(r)
            d = {"id": f"zn-{src}-{n}-{k}", "o": src, "pg": [list(c) for c in r], "y": round(la, 5), "x": round(lo, 5), "d": DATE, "e": evidence, **m}
            out.append(d); rings_by_ville[p.get("ville")].append(r)
    return out, rings_by_ville

def build_saemes():
    data = fetch(URLS["saemes"], "saemes.geojson")["features"]
    def make(p):
        return {"f": "paid", "z": f"zone {p.get('nom_de_zone') or ''}".strip(), "a": p.get("rues_concernees"), "t": saemes_text(p)}
    return polygon_feats("saemes", data, make, "zones-de-stationnement-voirie-saemes (Saemes, data.gouv.fr)")

def build_versailles():
    data = fetch(URLS["versailles"], "versailles.geojson")["features"]
    def make(p):
        z = p.get("ZONE_")
        if z not in ("PAYANT", "GRATUIT"): return None  # PRIVÉ 等不收
        t = p.get("TEMPS")
        return {"f": "paid" if z == "PAYANT" else "free", "a": (p.get("LibVoie") or "").title() or None, "z": p.get("QUARTIER"), "t": t if t and t != "Voies payantes" else None}
    return polygon_feats("versailles", data, make, "Stationnement (CA Versailles Grand Parc, data.gouv.fr，2017 年发布)")

def build_argenteuil():
    data = fetch(URLS["argenteuil"], "argenteuil.geojson")["features"]
    out = []
    for n, f in enumerate(data):
        p = f["properties"]
        for k, g in enumerate(lines(f["geometry"])):
            g = simplify(g); la, lo = (g[len(g) // 2][1], g[len(g) // 2][0])
            out.append({"id": f"zn-argenteuil-{n}-{k}", "o": "argenteuil", "g": g, "l": round(length_m(g)), "f": "paid", "z": p.get("ZONE"),
                        "a": (p.get("RUE") or "").title() or None, "t": p.get("COMPLEMENT"), "y": round(la, 5), "x": round(lo, 5), "d": DATE,
                        "e": "Le stationnement payant à Argenteuil (Ville d'Argenteuil, data.gouv.fr)"})
    return out

def infer(src, ville, insee, rings, roads_path):
    """市镇内、收费区外的居住类道路 → 推断记录（i=1，无 f）"""
    contour = fetch(f"https://geo.api.gouv.fr/communes/{insee}?fields=nom,code,contour&format=geojson&geometry=contour", f"contour_{insee}.json")
    boundary = parts(contour["geometry"])
    zones = Zones(rings)
    bx = [p[0] for r in boundary for p in r]; by = [p[1] for r in boundary for p in r]
    out, n = [], 0
    with open(roads_path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip("\x1e \n\r\t")
            if not line: continue
            try: r = json.loads(line)
            except ValueError: continue
            t, g = r.get("properties") or {}, r.get("geometry") or {}
            if g.get("type") != "LineString" or t.get("highway") not in INFER_HW or not t.get("name") or private(t): continue
            c = g["coordinates"]
            if not (min(bx) <= max(p[0] for p in c) and max(bx) >= min(p[0] for p in c) and min(by) <= max(p[1] for p in c) and max(by) >= min(p[1] for p in c)): continue
            # 沿线每 ~10 m 取样；样点在市镇内且离所有收费区面 > BUFFER_M 才算"区外"
            pts = []
            for a, b in zip(c, c[1:]):
                L = math.hypot((b[0] - a[0]) * 73000, (b[1] - a[1]) * 111000)
                k = max(1, int(L // 10))
                for i in range(k): pts.append((a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k))
            pts.append(tuple(c[-1]))
            ok = [any(inside(x, y, br) for br in boundary) and not zones.near(x, y) for x, y in pts]
            i = 0
            while i < len(pts):
                if not ok[i]: i += 1; continue
                j = i
                while j + 1 < len(pts) and ok[j + 1]: j += 1
                run = simplify([[round(x, 5), round(y, 5)] for x, y in pts[i:j + 1]])
                if len(run) > 1 and length_m(run) >= MIN_RUN_M:
                    mid = run[len(run) // 2]; n += 1
                    out.append({"id": f"in-{src}-{insee}-{n}", "o": src, "i": 1, "g": run, "l": round(length_m(run)), "a": t["name"], "y": mid[1], "x": mid[0], "d": DATE,
                                "e": f"zones-de-stationnement-voirie-saemes (Saemes, data.gouv.fr) + OpenStreetMap — {ville}"})
                i = j + 1
    return out


# ---- 市政府"arrêté"逐街列表（没有几何，只有街道名单）：按街道名匹配 OSM 道路 ----
ORDERS_DIR = os.path.join(ROOT, "data/street_orders")
TYPES = {"rue", "avenue", "boulevard", "place", "allee", "villa", "square", "chemin", "impasse", "ruelle", "contre", "cite", "passage", "voie", "route"}
STOP = {"de", "du", "des", "la", "le", "les", "l", "d", "et", "sur", "aux", "au", "en"}
ROAD_SKIP = {"footway", "path", "steps", "cycleway", "track", "bridleway", "corridor", "platform", "proposed", "construction", "service", "pedestrian"}
ZONE_RULE = {  # 每个区的卡片规则文字（法语，来源语言；时段来自 arrêté 原文）
    "violette": "Zone violette : payant, limité à 1 h", "orange": "Zone orange : payant, limité à 2 h", "verte": "Zone verte résidentielle : payant, limité à 8 h consécutives",
    "blanche": "Zone blanche : gratuit, limité à une demi-journée, disque européen obligatoire", "rouge": "Zone rouge : arrêt et stationnement interdits sauf aux emplacements prévus"}

PRIVATE_NAME = ("residence", "domaine", "cite", "parc", "hameau", "lotissement")

def private(t):
    """私有路 / 小区内部道路不推断：access=private/no/customers/delivery，或名字以 Résidence 等开头"""
    if t.get("access") in ("private", "no", "customers", "delivery", "permit"): return True
    w = toks(t.get("name") or "")
    return bool(w) and w[0] in PRIVATE_NAME

def toks(name):
    t = unicodedata.normalize("NFKD", name.lower()).encode("ascii", "ignore").decode()
    out = []
    for w in re.findall(r"[a-z0-9]+", t):
        w = {"onze": "11", "saint": "st", "sainte": "ste"}.get(w, w)
        if w not in STOP: out.append(w)
    return out

def key(name): return tuple(toks(name))
def core(name): return frozenset(w for w in toks(name) if w not in TYPES)

def order_text(entries, hours):
    """同一街道的多条记录 → (f, 区, 卡片文字)。有路段限定/多个区/特殊时段 → f=None（灰色，待核实），文字列出全部条款。"""
    lines = []
    for e in entries:
        bits = [ZONE_RULE.get(e["zone"], e["zone"])]
        if e.get("days") and not e.get("special"): bits.append(f"{e['days']}, {hours}" if e["zone"] != "blanche" else f"{e['days']} (9h00–12h30 / 14h00–19h00)")
        elif e.get("days"): bits.append(e["days"])
        bits.append("(" + e["limits"] + ")" if e.get("limits") else "(toute la rue)")
        lines.append(" ".join(bits))
    zones = {e["zone"] for e in entries}
    simple = len(entries) == 1 and not entries[0].get("limits") and not entries[0].get("special") and entries[0]["zone"] != "rouge"
    f = None
    if simple: f = "free" if entries[0]["zone"] == "blanche" else "paid"
    z = "zone " + "/".join(sorted(zones))
    if not simple: lines.append("Tronçon / côté / zones multiples : voir la signalisation")
    return f, z, " ; ".join(lines)

def build_order(path, roads_path):
    od = json.load(open(path, encoding="utf-8"))
    contour = fetch(f"https://geo.api.gouv.fr/communes/{od['insee']}?fields=nom,code,contour&format=geojson&geometry=contour", f"contour_{od['insee']}.json")
    boundary = parts(contour["geometry"])
    bx = [p[0] for r in boundary for p in r]; by = [p[1] for r in boundary for p in r]
    by_key, by_core = {}, set()
    for e in od["entries"]:
        by_key.setdefault(key(e["street"]), []).append(e); by_core.add(core(e["street"]))
    ev = f"{od['ref']} ({od['date']}) — {od['title']}"
    painted, inferred, hit, fuzzy = [], [], set(), 0
    n = 0
    with open(roads_path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip("\x1e \n\r\t")
            if not line: continue
            try: r = json.loads(line)
            except ValueError: continue
            t, g = r.get("properties") or {}, r.get("geometry") or {}
            hw, name = t.get("highway"), t.get("name")
            if g.get("type") != "LineString" or not name or hw in ROAD_SKIP: continue
            c = g["coordinates"]
            if not (min(bx) <= max(p[0] for p in c) and max(bx) >= min(p[0] for p in c) and min(by) <= max(p[1] for p in c) and max(by) >= min(p[1] for p in c)): continue
            pts = []
            for a, b in zip(c, c[1:]):
                L = math.hypot((b[0] - a[0]) * 73000, (b[1] - a[1]) * 111000)
                k = max(1, int(L // 10))
                for i in range(k): pts.append((a[0] + (b[0] - a[0]) * i / k, a[1] + (b[1] - a[1]) * i / k))
            pts.append(tuple(c[-1]))
            ok = [any(inside(x, y, br) for br in boundary) for x, y in pts]
            if not any(ok): continue
            # 只取在市镇内的连续段
            runs, i = [], 0
            while i < len(pts):
                if not ok[i]: i += 1; continue
                j = i
                while j + 1 < len(pts) and ok[j + 1]: j += 1
                runs.append([[round(x, 5), round(y, 5)] for x, y in pts[i:j + 1]]); i = j + 1
            k_ = key(name); matched = by_key.get(k_)
            for run in runs:
                run = simplify(run)
                if len(run) < 2 or length_m(run) < 8: continue
                mid = run[len(run) // 2]; n += 1
                base = {"g": run, "l": round(length_m(run)), "a": name, "y": mid[1], "x": mid[0], "d": DATE, "o": "antony"}
                if matched:
                    hit.add(k_); f, z, tx = order_text(matched, od["hours"])
                    d = {"id": f"or-antony-{n}", "z": z, "t": tx, "e": ev, **base}
                    if f: d["f"] = f
                    painted.append(d)
                elif core(name) in by_core: fuzzy += 1  # 名字核心相同但类型词不同（如 Rue/Avenue）：不画也不推断
                elif hw in INFER_HW and not private(t):
                    inferred.append({"id": f"in-antony-{n}", "i": 1, "t": f"Rue absente de l'arrêté général {od['ref']} du {od['date']} (stationnement payant ou à durée limitée)", "e": ev + " + OpenStreetMap", **base})
    missing = sorted({e["street"] for e in od["entries"] if key(e["street"]) not in hit})
    return painted, inferred, missing, fuzzy

def main(roads_path=None):
    allf, rings_all = [], {}
    for src, fn in (("saemes", build_saemes), ("versailles", build_versailles)):
        fs, rings = fn(); allf += fs; rings_all[src] = rings
        print(f"{src}: {len(fs)} 个分区面")
    a = build_argenteuil(); allf += a; print(f"argenteuil: {len(a)} 段收费街道")
    inferred = 0
    if roads_path:
        for src, vs in INFER.items():
            for ville, insee in vs.items():
                rs = rings_all[src].get(ville)
                if not rs: print(f"  {ville}: 数据里没有收费区面，跳过推断"); continue
                fs = infer(src, ville, insee, rs, roads_path); allf += fs; inferred += len(fs)
                print(f"推断层 {ville}: {len(fs)} 段（{round(sum(f['l'] for f in fs) / 1000, 1)} km）")
        for fn in sorted(os.listdir(ORDERS_DIR)) if os.path.isdir(ORDERS_DIR) else []:
            if not fn.endswith(".json"): continue
            pa, inf, missing, fuzzy = build_order(os.path.join(ORDERS_DIR, fn), roads_path)
            allf += pa + inf; inferred += len(inf)
            print(f"arrêté {fn}: 画出 {len(pa)} 段、推断 {len(inf)} 段（{round(sum(f['l'] for f in inf) / 1000, 1)} km）；名字相近未处理 {fuzzy} 段")
            if missing: print("  OSM 里没匹配到的街道（检查拼写/是否为停车场）:", "; ".join(missing))
    else: print("没有提供 roads.geojsonseq：跳过推断层")
    # 并入 street 图层：先清掉本脚本上次写入的记录，再按 0.05° 网格写入
    d = os.path.join(OUT, "street"); os.makedirs(d, exist_ok=True)
    cells = defaultdict(list)
    for fn in os.listdir(d):
        if not fn.endswith(".json"): continue
        fs = [f for f in json.load(open(os.path.join(d, fn), encoding="utf-8")) if f.get("o") not in SRC_IDS]
        cells[fn[:-5]] = fs
    for f in allf: cells[f"{math.floor(f['x'] / CELL)}_{math.floor(f['y'] / CELL)}"].append(f)
    total = 0
    for c, fs in cells.items():
        if not fs:
            p = os.path.join(d, c + ".json")
            if os.path.exists(p): os.remove(p)
            continue
        json.dump(fs, open(os.path.join(d, c + ".json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":")); total += len(fs)
    ip = os.path.join(OUT, "index.json"); idx = json.load(open(ip))
    idx["layers"]["street"] = {"count": total, "cells": sorted(c for c, fs in cells.items() if fs), "cell": CELL}
    json.dump(idx, open(ip, "w"), separators=(",", ":"))
    print(f"street 图层共 {total} 条（新增官方分区 {len(allf) - inferred}，推断 {inferred}）")

if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else None)
