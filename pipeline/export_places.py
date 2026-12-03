#!/usr/bin/env python3
"""构建网站时运行：把公开库 parking 里的 place_overrides（管理员手工 + 自动确认）叠加到 web/src/lib/data/places.json（构建产物，不提交）。
规则：管理员设置的一律生效；自动确认的只对 confidence != 'high' 的停车场生效（高可信的官方数据，自动结果不覆盖，留给管理员在后台决定）。
无 Cloudflare 凭据或没有覆盖时什么也不做。日志只打印数量。"""
import json, os, sys, datetime as dt

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
sys.path.insert(0, HERE)
PLACES = os.path.join(ROOT, "web/src/lib/data/places.json")
FEES = {"free", "conditional", "paid", "unknown"}


def apply(places, overrides, today):
    """原地修改 places，返回应用条数"""
    by = {p["id"]: p for p in places}
    n = 0
    for o in overrides:
        p = by.get(o["place_id"])
        if not p: continue
        if o["source"] == "auto" and p.get("confidence") == "high": continue
        if o["field"] == "fee" and o["value"] in FEES: v = o["value"]
        elif o["field"] == "spaces" and str(o["value"]).isdigit(): v = int(o["value"])
        else: continue
        if p.get(o["field"]) != v:
            p[o["field"]] = v; p["checked"] = today; n += 1
    return n


def main():
    if not (os.environ.get("CLOUDFLARE_API_TOKEN") and os.environ.get("CLOUDFLARE_ACCOUNT_ID")): print("无 Cloudflare 凭据：跳过停车场覆盖层。"); return 0
    import cf
    acct = os.environ["CLOUDFLARE_ACCOUNT_ID"]; name = os.environ.get("D1_NAME", "parking")
    r = json.loads(cf._call("GET", f"/accounts/{acct}/d1/database?name={name}&per_page=50"))
    ids = [d["uuid"] for d in r.get("result") or [] if d["name"] == name]
    if not ids: print("找不到公开 D1：跳过。"); return 0
    q = json.loads(cf._call("POST", f"/accounts/{acct}/d1/database/{ids[0]}/query", {"sql": "SELECT place_id, field, value, source FROM place_overrides", "params": []}))
    rows = q["result"][0].get("results") or []
    if not rows: print("没有停车场覆盖。"); return 0
    places = json.load(open(PLACES, encoding="utf-8"))
    n = apply(places, rows, dt.date.today().isoformat())
    json.dump(places, open(PLACES, "w", encoding="utf-8"), ensure_ascii=False, separators=(",", ":"))
    print(f"D1 → 停车场覆盖：{len(rows)} 条，实际改动 {n} 处")
    return 0


if __name__ == "__main__": sys.exit(main())
