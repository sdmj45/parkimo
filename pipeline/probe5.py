#!/usr/bin/env python3
"""计费器推断可行性：OSM 里的停车计费器点位（vending=parking_tickets / amenity=parking_meter）离已核实街段有多近。
用 Antony 已核实的收费/免费街段做真值，统计各距离阈值下的命中率与误报率；日志只打印汇总数字。"""
import json, math, os, sys, time, urllib.parse, urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cf, osm

Q = '[out:json][timeout:180];area["ref:INSEE"="{a}"]["boundary"="administrative"]->.a;(node(area.a)["amenity"="vending_machine"]["vending"="parking_tickets"];node(area.a)["amenity"="parking_meter"];);out;'


def meters(code):
    for i in range(4):
        for ep in osm.OVERPASS:
            try:
                req = urllib.request.Request(ep, data=urllib.parse.urlencode({"data": Q.format(a=code)}).encode(), headers={"User-Agent": "parkimo-pipeline/1.0"})
                with urllib.request.urlopen(req, timeout=200) as r: return [(e["lon"], e["lat"]) for e in json.loads(r.read())["elements"]]
            except Exception: time.sleep(5 + 5 * i)
    return None


def dist_m(p, line):
    kx, ky = 73000, 111000; best = 1e9
    for a, b in zip(line, line[1:]):
        ax, ay, bx, by = a[0] * kx, a[1] * ky, b[0] * kx, b[1] * ky; px, py = p[0] * kx, p[1] * ky
        dx, dy = bx - ax, by - ay; t = 0 if dx == dy == 0 else max(0, min(1, ((px - ax) * dx + (py - ay) * dy) / (dx * dx + dy * dy)))
        best = min(best, math.hypot(px - ax - t * dx, py - ay - t * dy))
    return best


def main():
    ms = meters("92"); print(f"92 省 OSM 计费器点位：{len(ms) if ms is not None else '取失败'}")
    if not ms: return 0
    st = cf.Store()
    rows = st.query("SELECT insee, street, fee, geom FROM segments WHERE kind='rule' AND status='verified' AND geom IS NOT NULL")
    seen, segs, per = set(), [], {}
    for r in rows:
        if (r["insee"], r["street"]) in seen or r["fee"] not in ("paid", "free"): continue
        try: lines = json.loads(r["geom"])
        except Exception: continue
        lines = [ln for ln in lines if len(ln) > 1]
        if not lines: continue
        seen.add((r["insee"], r["street"]))
        d = min(min(dist_m(m, ln) for m in ms) for ln in lines); segs.append((r["fee"], d)); per[r["insee"]] = per.get(r["insee"], 0) + 1
    print(f"有真值的街段：收费 {sum(f == 'paid' for f, _ in segs)}，免费 {sum(f == 'free' for f, _ in segs)}（来自 {len(per)} 个市镇）")
    for th in (20, 40, 60, 100):
        p = [d <= th for f, d in segs if f == "paid"]; fr = [d <= th for f, d in segs if f == "free"]
        print(f"阈值 {th} 米：收费街段附近有计费器 {sum(p)}/{len(p)}；免费街段附近有计费器（误报）{sum(fr)}/{len(fr)}")
    return 0


if __name__ == "__main__": sys.exit(main())
