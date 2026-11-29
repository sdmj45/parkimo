#!/usr/bin/env python3
"""生成按视野加载的图层分块（充电桩、无障碍车位、送货区）到 web/static/layers/。
用法: python3 -I scripts/build_layers.py <irve.csv> <paris_sp.json>
  irve.csv     = 全国 IRVE 静态库（data.gouv.fr，Licence Ouverte v2.0 Etalab）
  paris_sp.json= 巴黎路边车位导出（regpri 为 GIG/GIC、LIVRAISON；opendata.paris.fr，ODbL）
分块：0.05° 网格，文件名 {cx}_{cy}.json，cx=floor(lon/0.05)，cy=floor(lat/0.05)。
范围与站点 BBOX 一致（法国本土；充电桩全国 4.9 万站，用 0.1° 网格控制文件数；无障碍/送货区仅巴黎，0.05°）；paris_sp.json 传 - 时保留已有的 pmr/delivery 图层（仅巴黎有数据）；数据不确定的字段留空，不猜测。"""
import csv, json, math, os, shutil, sys
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, "web/static/layers")
BBOX = (41.2, 51.2, -5.6, 9.8)  # 南,北,西,东（法国本土）；与 web/src/lib/config.ts 保持一致
CELL = 0.05
CELL_EV = 0.1  # 全国充电桩：0.1° 网格，约 4800 个文件（Cloudflare Pages 上限 20000）
csv.field_size_limit(10**9)

def inside(la, lo):
    return BBOX[0] <= la <= BBOX[1] and BBOX[2] <= lo <= BBOX[3]

def cell(la, lo, size=CELL):
    return f"{math.floor(lo / size)}_{math.floor(la / size)}"

def num(s):
    try: return float(s)
    except (TypeError, ValueError): return None

def ev(path):
    st = {}
    for r in csv.DictReader(open(path, encoding="utf-8")):
        la, lo = num(r["consolidated_latitude"]), num(r["consolidated_longitude"])
        if la is None or lo is None or not inside(la, lo): continue
        sid = r["id_station_itinerance"]
        key = sid if sid and sid != "Non concerné" else f"{r['nom_station']}|{la:.4f}|{lo:.4f}"
        s = st.setdefault(key, {"id": "ev-" + str(len(st)), "y": round(la, 5), "x": round(lo, 5), "n": r["nom_station"].strip(),
            "a": r["adresse_station"].strip(), "o": (r["nom_operateur"] or r["nom_enseigne"]).strip(), "k": 0, "w": 0,
            "t": set(), "h": r["horaires"].strip(), "c": r["condition_acces"].strip(), "f": r["gratuit"].strip().upper(), "m": r["accessibilite_pmr"].strip(), "d": r["date_maj"][:10]})
        s["k"] += 1
        p = num(r["puissance_nominale"])
        if p and p > s["w"]: s["w"] = p
        for col, lab in (("prise_type_2", "T2"), ("prise_type_combo_ccs", "CCS"), ("prise_type_chademo", "CHAdeMO"), ("prise_type_ef", "EF")):
            if r[col].upper() == "TRUE": s["t"].add(lab)
    out = []
    for s in st.values():
        s["t"] = ",".join(sorted(s["t"]))
        s["w"] = int(s["w"]) if s["w"] else None
        out.append({k: v for k, v in s.items() if v not in ("", None)})
    return out

def paris(path, regpri, prefix):
    out = []
    for i, r in enumerate(json.load(open(path))):
        if r["regpri"] != regpri or not r.get("geo_point_2d"): continue
        la, lo = r["geo_point_2d"]["lat"], r["geo_point_2d"]["lon"]
        if not inside(la, lo): continue
        addr = " ".join(str(x) for x in (r.get("numvoie"), r.get("typevoie"), r.get("nomvoie")) if x).strip()
        d = {"id": f"{prefix}-{r.get('id_old') or i}", "y": round(la, 5), "x": round(lo, 5), "a": f"{addr}, Paris {r['arrond']}" if r.get("arrond") else addr,
             "k": r.get("placal"), "r": r.get("regpar"), "d": (r.get("datereleve") or "")[:10]}
        if d["d"].startswith("1970"): d["d"] = ""
        out.append({k: v for k, v in d.items() if v not in ("", None)})
    return out

def write(layer, feats, size=CELL):
    d = os.path.join(OUT, layer)
    shutil.rmtree(d, ignore_errors=True); os.makedirs(d)
    cells = defaultdict(list)
    for f in feats: cells[cell(f["y"], f["x"], size)].append(f)
    for c, fs in cells.items():
        json.dump(fs, open(os.path.join(d, c + ".json"), "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    return {"count": len(feats), "cells": sorted(cells), "cell": size}

if __name__ == "__main__":
    irve, sp = sys.argv[1], sys.argv[2]
    if sp == "-":
        old = json.load(open(os.path.join(OUT, "index.json")))["layers"]
        idx = {"cell": CELL, "layers": {**old, "ev": write("ev", ev(irve), CELL_EV)}}  # 保留 pmr/delivery/street
    else:
        idx = {"cell": CELL, "layers": {
            "ev": write("ev", ev(irve), CELL_EV),
            "pmr": write("pmr", paris(sp, "GIG/GIC", "pmr")),
            "delivery": write("delivery", paris(sp, "LIVRAISON", "liv")),
        }}
    if "street" not in idx["layers"]:  # 路边停车图层由 build_osm_street.py 生成，这里保留
        try: idx["layers"]["street"] = json.load(open(os.path.join(OUT, "index.json")))["layers"]["street"]
        except (OSError, KeyError): pass
    json.dump(idx, open(os.path.join(OUT, "index.json"), "w"), separators=(",", ":"))
    print({k: v["count"] for k, v in idx["layers"].items()})
