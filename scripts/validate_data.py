#!/usr/bin/env python3
"""数据质量校验：坐标、必填字段、来源链接、过期日期、重复点。
错误（error）使退出码为 1，警告（warn）只写入报告。用法：python3 scripts/validate_data.py [--report docs/data-quality.md]"""
import json, math, sys, datetime as dt
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLACES = ROOT / "web/src/lib/data/places.json"
STREET = ROOT / "web/src/lib/data/street_rules.json"
TODAY = dt.date.today()
STALE_DAYS = 365
BBOX = (48.0, 49.3, 1.4, 3.6)  # 法兰西岛大区外框（lat_min, lat_max, lon_min, lon_max）
FEES = {"free", "conditional", "paid", "unknown"}
CONF = {"high", "medium", "low"}

errors, warns = [], []
def err(i, m): errors.append(f"{i}: {m}")
def warn(i, m): warns.append(f"{i}: {m}")

def age(s):
    try: return (TODAY - dt.date.fromisoformat(str(s)[:10])).days
    except Exception: return None

def meters(a, b):
    dy = (a["lat"] - b["lat"]) * 111_000
    dx = (a["lon"] - b["lon"]) * 111_000 * math.cos(math.radians(a["lat"]))
    return math.hypot(dx, dy)

def subscribers_only(p):
    """仅供订户的停车场（同一建筑常有公共+订户两条记录，且没有公开价目）"""
    return "abonn" in f"{p.get('hours') or ''} {p.get('usage') or ''}".lower()

def check_places():
    places = json.loads(PLACES.read_text())
    ids = Counter(p.get("id") for p in places)
    for p in places:
        i = p.get("id") or f"(无 id) {p.get('name')}"
        if ids[p.get("id")] > 1: err(i, "id 重复")
        for k in ("id", "name", "type", "lat", "lon", "fee", "confidence", "sources"):
            if p.get(k) in (None, "", []): err(i, f"缺少必填字段 {k}")
        lat, lon = p.get("lat"), p.get("lon")
        if isinstance(lat, (int, float)) and isinstance(lon, (int, float)):
            if not (BBOX[0] <= lat <= BBOX[1] and BBOX[2] <= lon <= BBOX[3]): err(i, f"坐标超出法兰西岛范围 ({lat}, {lon})")
        else: err(i, "坐标不是数字")
        if p.get("fee") not in FEES: err(i, f"fee 取值非法：{p.get('fee')}")
        if p.get("confidence") not in CONF: err(i, f"confidence 取值非法：{p.get('confidence')}")
        srcs = p.get("sources") or []
        if not any(str(s).startswith("http") for s in srcs): warn(i, "没有可点击的来源链接")
        a = age(p.get("checked"))
        if a is None: warn(i, "缺少或无法解析 checked 日期")
        elif a > STALE_DAYS: warn(i, f"数据已过期 {a} 天（>{STALE_DAYS}）")
        if p.get("geo") == "geocoded-approx": warn(i, "坐标为近似地理编码")
        if p.get("fee") == "paid" and not p.get("rate") and not p.get("rateNote") and not subscribers_only(p): warn(i, "收费但没有任何价格信息")
    # 重复点：同名且 <50 m，或任意两点 <5 m（空间网格加速）
    grid = {}
    for p in places:
        if isinstance(p.get("lat"), (int, float)) and isinstance(p.get("lon"), (int, float)):
            grid.setdefault((round(p["lat"], 3), round(p["lon"], 3)), []).append(p)
    seen = set()
    for (gy, gx), cell in grid.items():
        near = [q for dy in (-0.001, 0, 0.001) for dx in (-0.001, 0, 0.001) for q in grid.get((round(gy + dy, 3), round(gx + dx, 3)), [])]
        for a_ in cell:
            for b_ in near:
                if a_["id"] >= b_["id"] or (a_["id"], b_["id"]) in seen: continue
                d = meters(a_, b_)
                same = (a_.get("name") or "").strip().lower() == (b_.get("name") or "").strip().lower()
                if subscribers_only(a_) != subscribers_only(b_): continue  # 同址的公共/订户两种运营，不算重复
                if d < 5 or (same and d < 50):
                    seen.add((a_["id"], b_["id"]))
                    warn(f"{a_['id']} / {b_['id']}", f"疑似重复点（相距 {d:.0f} m，{'同名' if same else '不同名'}）")
    return len(places)

def check_street():
    rules = json.loads(STREET.read_text())
    ids = Counter(r.get("id") for r in rules)
    for r in rules:
        i = r.get("id") or "(无 id)"
        if ids[r.get("id")] > 1: err(i, "id 重复")
        for k in ("id", "scope", "label", "note", "sources", "checked", "confidence"):
            if r.get(k) in (None, "", []): err(i, f"缺少必填字段 {k}")
        if r.get("confidence") not in CONF: err(i, "confidence 取值非法")
        for s in r.get("sources") or []:
            if not str(s).startswith("https://"): err(i, f"来源不是 https 链接：{s}")
        a = age(r.get("checked"))
        if a is None: err(i, "checked 日期无法解析")
        elif a > STALE_DAYS: warn(i, f"路边规则已过期 {a} 天")
        sd = age(r.get("source_date") or "")
        if r.get("source_date") and sd is not None and sd > 2 * STALE_DAYS: warn(i, f"来源页面日期较旧（{r['source_date']}）")
    return len(rules)

def main():
    n_p, n_s = check_places(), check_street()
    lines = [f"# 数据质量报告", "", f"生成日期：{TODAY}（由 `scripts/validate_data.py` 生成，请勿手改）", "",
             f"- 停车场 {n_p} 个，路边规则 {n_s} 条", f"- 错误 {len(errors)} 条（CI 会失败），警告 {len(warns)} 条", ""]
    for title, items in (("错误", errors), ("警告", warns)):
        lines.append(f"## {title}")
        if not items: lines += ["", "无。", ""]; continue
        by = Counter(x.split("：", 1)[1].split("（")[0][:20] if "：" in x else x.split(": ", 1)[1][:20] for x in items)
        lines += ["", "汇总：" + "；".join(f"{k} × {v}" for k, v in by.most_common(8)), ""]
        lines += [f"- {x}" for x in items[:200]]
        if len(items) > 200: lines.append(f"- …另有 {len(items) - 200} 条")
        lines.append("")
    report = "\n".join(lines)
    if "--report" in sys.argv:
        out = Path(sys.argv[sys.argv.index("--report") + 1]); out.parent.mkdir(parents=True, exist_ok=True); out.write_text(report)
    print(f"places={n_p} street_rules={n_s} errors={len(errors)} warnings={len(warns)}")
    for x in errors[:30]: print("ERROR", x)
    sys.exit(1 if errors else 0)

if __name__ == "__main__":
    main()
