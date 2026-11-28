#!/usr/bin/env python3
"""把已批准的纠错写进数据。读环境变量 CORRECTION（JSON：id, place_id, kind, message, patch）。
- 有 patch：只改白名单字段，checked 设为今天，记录来源；
- 无 patch：只在 data/corrections/ 写一条记录，由人工改数据。
反馈原文只写入文件，不进入 shell。"""
import json, os, sys, datetime as dt
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PLACES = ROOT / "web/src/lib/data/places.json"
OUT = ROOT / "data/corrections"
FIELDS = {"hours", "fee", "rateNote", "spaces", "address", "freeRule", "notes", "operator"}
FEES = {"free", "conditional", "paid", "unknown"}

def apply(places, c, today):
    """返回 (changed, 说明)。places 原地修改。"""
    patch = c.get("patch") or {}
    p = next((x for x in places if x["id"] == c["place_id"]), None)
    if not p: return False, "找不到该停车场 id，仅记录"
    changes = []
    for k, v in patch.items():
        if k == "add_source":
            if isinstance(v, str) and v.startswith("https://") and v not in p["sources"]:
                p["sources"].append(v); changes.append(f"sources += {v}")
        elif k in FIELDS:
            if k == "fee" and v not in FEES: continue
            if p.get(k) != v: changes.append(f"{k}: {p.get(k)!r} → {v!r}"); p[k] = v
    if changes: p["checked"] = today
    return bool(changes), "；".join(changes) or "补丁没有产生变化"

def main():
    c = json.loads(os.environ["CORRECTION"])
    today = dt.date.today().isoformat()
    if not isinstance(c.get("id"), int) or not isinstance(c.get("place_id"), str): sys.exit("非法纠错数据")
    places = json.loads(PLACES.read_text())
    changed, note = apply(places, c, today) if c.get("patch") else (False, "无补丁，需人工修改数据")
    if changed:
        PLACES.write_text(json.dumps(places, ensure_ascii=False, separators=(",", ":")))
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / f"{c['id']}.json").write_text(json.dumps({"id": c["id"], "place_id": c["place_id"], "kind": c.get("kind"), "message": c.get("message"), "patch": c.get("patch"), "applied": changed, "note": note, "date": today}, ensure_ascii=False, indent=2) + "\n")
    print(("已修改数据：" if changed else "仅记录：") + note)

if __name__ == "__main__":
    main()
