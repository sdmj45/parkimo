"""给一批点（或轮廓）找最近的有名道路。流式读取 osmium 导出的 geojsonseq（只含 name/highway 的线），
只处理目标点附近的格子，内存很小。OSM 数据 © OpenStreetMap contributors, ODbL。"""
import json, math
from collections import defaultdict

SKIP_HW = {"footway", "path", "steps", "cycleway", "track", "bridleway", "corridor", "platform", "proposed", "construction", "pedestrian_area"}
G = 2000  # 格子约 55 m × 37 m

def seg_dist(px, py, ax, ay, bx, by):
    """点到线段的距离（米，本地平面近似）"""
    dx, dy = (bx - ax) * 73000, (by - ay) * 111000
    qx, qy = (px - ax) * 73000, (py - ay) * 111000
    n = dx * dx + dy * dy
    t = max(0, min(1, (qx * dx + qy * dy) / n)) if n else 0
    return math.hypot(qx - t * dx, qy - t * dy)

def nearest(targets, roads_path, max_d=20):
    """targets: {key: [(x, y), ...]}；返回 {key: 道路名}（max_d 米内最近的有名道路，找不到的 key 不出现）"""
    grid = defaultdict(list)
    for key, pts in targets.items():
        for x, y in pts: grid[(math.floor(x * G), math.floor(y * G))].append((key, x, y))
    best = {}
    with open(roads_path, encoding="utf-8") as fh:
        for line in fh:
            line = line.strip("\x1e \n\r\t")
            if not line: continue
            try: r = json.loads(line)
            except ValueError: continue
            t, g = r.get("properties") or {}, r.get("geometry") or {}
            name = t.get("name")
            if not name or g.get("type") != "LineString" or t.get("highway") in SKIP_HW: continue
            c = g["coordinates"]
            for a, b in zip(c, c[1:]):
                x0, x1 = sorted((a[0], b[0])); y0, y1 = sorted((a[1], b[1]))
                for cx in range(math.floor((x0 - 0.0004) * G), math.floor((x1 + 0.0004) * G) + 1):
                    for cy in range(math.floor((y0 - 0.0003) * G), math.floor((y1 + 0.0003) * G) + 1):
                        for key, px, py in grid.get((cx, cy), ()):
                            d = seg_dist(px, py, a[0], a[1], b[0], b[1])
                            if d <= max_d and d < best.get(key, (1e9,))[0]: best[key] = (d, name)
    return {k: v[1] for k, v in best.items()}
