"""街道名 → OSM 道路几何（Overpass，按 INSEE 取市镇内有名字的道路）。
- 名字规范化后完全相同才算匹配；对不上的标记出来（不模糊猜）。
- 有"起点/终点"路口名的分段：在街上找到与两条交叉道路的交点并截取；找不到或有歧义 → 整条街画出并标 partial。"""
import json, math, time, urllib.parse, urllib.request
from names import key, core

OVERPASS = ["https://overpass-api.de/api/interpreter", "https://overpass.kumi.systems/api/interpreter"]
SKIP_HW = {"footway", "path", "steps", "cycleway", "track", "bridleway", "corridor", "platform", "proposed", "construction", "service", "pedestrian"}
INFER_HW = {"residential", "living_street", "unclassified"}
PRIVATE_NAME = ("residence", "domaine", "cite", "parc", "hameau", "lotissement")


def fetch_ways(insee):
    q = f'[out:json][timeout:120];area["ref:INSEE"="{insee}"]["boundary"="administrative"]->.a;way(area.a)["highway"]["name"];out geom tags;'
    last = None
    for i in range(4):
        for ep in OVERPASS:
            try:
                req = urllib.request.Request(ep, data=urllib.parse.urlencode({"data": q}).encode(), headers={"User-Agent": "parkimo-pipeline/1.0"})
                with urllib.request.urlopen(req, timeout=180) as r: return json.loads(r.read())["elements"]
            except Exception as e: last = e; time.sleep(5 + 5 * i)
    raise RuntimeError("Overpass 失败")


def m(a, b):
    return math.hypot((b[0] - a[0]) * 73000, (b[1] - a[1]) * 111000)


def length(line): return sum(m(a, b) for a, b in zip(line, line[1:]))


def to_lines(els):
    """Overpass 元素 → {name_key: {"name","hw","private","lines":[[ [lon,lat],… ]]}}"""
    out = {}
    for e in els:
        t = e.get("tags") or {}; hw = t.get("highway"); g = e.get("geometry")
        if not t.get("name") or hw in SKIP_HW or not g or len(g) < 2: continue
        o = out.setdefault(key(t["name"]), {"name": t["name"], "hw": set(), "private": False, "lines": []})
        o["hw"].add(hw)
        if t.get("access") in ("private", "no", "customers", "delivery", "permit"): o["private"] = True
        o["lines"].append([[p["lon"], p["lat"]] for p in g])
    return out


def chain(lines):
    """把首尾相接的路段合并成长折线（贪心，保证同一条街的段落尽量连成一条）"""
    ls = [list(l) for l in lines]; merged = True
    while merged and len(ls) > 1:
        merged = False
        for i in range(len(ls)):
            for j in range(len(ls)):
                if i == j: continue
                a, b = ls[i], ls[j]
                if a[-1] == b[0]: ls[i] = a + b[1:]
                elif a[-1] == b[-1]: ls[i] = a + b[-2::-1]
                elif a[0] == b[0]: ls[i] = b[::-1] + a[1:]
                elif a[0] == b[-1]: ls[i] = b + a[1:]
                else: continue
                ls.pop(j); merged = True; break
            if merged: break
    return ls


def near_idx(line, cross_lines, tol=18):
    """line 上离任一交叉道路 ≤ tol 米的顶点序号，按连续区间合并后取各区间的中间点"""
    hit = []
    for i, p in enumerate(line):
        if any(m(p, q) <= tol for cl in cross_lines for q in cl): hit.append(i)
    groups = []
    for i in hit:
        if groups and i - groups[-1][-1] <= 2: groups[-1].append(i)
        else: groups.append([i])
    return [g[len(g) // 2] for g in groups]


def slice_between(lines, from_lines, to_lines_):
    """在 lines 的某一条链上，唯一的 from 交点和唯一的 to 交点之间截取。成功返回 [[lon,lat],…]；否则 None。"""
    res = []
    for ln in chain(lines):
        a, b = near_idx(ln, from_lines), near_idx(ln, to_lines_)
        if len(a) == 1 and len(b) == 1 and a[0] != b[0]:
            i, j = sorted((a[0], b[0])); res.append(ln[i:j + 1])
        elif len(a) + len(b) > 0 and (len(a) > 1 or len(b) > 1): return None  # 歧义
    return res[0] if len(res) == 1 else None


def center(lines):
    ln = max(lines, key=length); p = ln[len(ln) // 2]
    return p[1], p[0]


def simplify(line, tol_m=1.5):
    if len(line) < 3: return line
    out = [line[0]]
    for p in line[1:-1]:
        if m(out[-1], p) >= tol_m: out.append(p)
    out.append(line[-1]); return out


def locate(ways, seg):
    """segment dict → (geom_lines|None, geom_status, partial)；geom_lines 是折线列表"""
    w = ways.get(key(seg["street"]))
    if not w: return None, "none", 0
    full = [simplify(l) for l in chain(w["lines"])]
    wanted_partial = bool(seg.get("limits_fr") or seg.get("from_street") or seg.get("to_street"))
    if not wanted_partial: return full, "full", 0
    f, t = ways.get(key(seg.get("from_street") or "")), ways.get(key(seg.get("to_street") or ""))
    if f and t:
        s = slice_between(w["lines"], f["lines"], t["lines"])
        if s: return [simplify(s)], "part", 0
    return full, "full", 1
