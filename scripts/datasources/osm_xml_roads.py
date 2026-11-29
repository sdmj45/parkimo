#!/usr/bin/env python3
"""把 OSM API 分块 XML（/api/0.6/map?bbox=…）转成与 update-osm.yml 的 roads.geojsonseq 同格式的有名道路线。
用法: python3 -I scripts/datasources/osm_xml_roads.py out.geojsonseq tile1.xml tile2.xml …
仅用于本地验证（全大区由 GitHub Actions 的 osmium 导出）。OSM 数据 © OpenStreetMap contributors, ODbL。"""
import json, sys, xml.etree.ElementTree as ET

def main(out, files):
    nodes, ways = {}, {}
    for f in files:
        try: root = ET.parse(f).getroot()
        except ET.ParseError: continue
        for n in root.iter("node"): nodes[n.get("id")] = (float(n.get("lon")), float(n.get("lat")))
        for w in root.iter("way"):
            t = {x.get("k"): x.get("v") for x in w.findall("tag")}
            if "highway" in t: ways[w.get("id")] = (t, [r.get("ref") for r in w.findall("nd")])
    with open(out, "w", encoding="utf-8") as fh:
        for t, refs in ways.values():
            c = [nodes[r] for r in refs if r in nodes]
            if len(c) > 1:
                fh.write(json.dumps({"type": "Feature", "properties": {k: t[k] for k in ("name", "highway", "access") if k in t}, "geometry": {"type": "LineString", "coordinates": c}}, ensure_ascii=False) + "\n")
    print(len(ways), "highway ways")

if __name__ == "__main__": main(sys.argv[1], sys.argv[2:])
