#!/usr/bin/env python3
"""把 data/street_orders/*.json（市长令逐街转写，如 Antony）迁入 D1，原 JSON 存入 R2；之后可从仓库删除这些文件。
用法：python3 -I pipeline/migrate_orders.py [目录=data/street_orders]   可重复运行（先清掉该市镇的 manual 记录）。"""
import json, os, re, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cf, osm, publish, fetch
from names import key, core

ZONES = {  # 区 → (收费?, 最长分钟)。含义来自 arrêté 原文转写（见 data 文件 note）；rouge 按用户现场确认（Rue Velpeau 实为收费）归为收费
    "violette": ("paid", 60), "orange": ("paid", 120), "verte": ("paid", 480), "blanche": ("free", None), "rouge": ("paid", None)}
QUOTE = {"violette": "Zone violette : payant, limité à 1 h", "orange": "Zone orange : payant, limité à 2 h", "verte": "Zone verte résidentielle : payant, limité à 8 h consécutives",
         "blanche": "Zone blanche : gratuit, limité à une demi-journée, disque européen obligatoire", "rouge": "Zone rouge : arrêt et stationnement interdits sauf aux emplacements prévus (stationnement payant selon la signalisation)"}
H = [("09:00", "12:30"), ("14:00", "18:30")]
def sched(days_text):
    if not days_text: return []
    if "dim matin" in days_text: return [{"d": [1, 2, 3, 4, 5, 6], "f": f, "t": t} for f, t in H] + [{"d": [7], "f": "09:00", "t": "12:30"}]
    if "lun–sam" in days_text: return [{"d": [1, 2, 3, 4, 5, 6], "f": f, "t": t} for f, t in H]
    if "lun–ven" in days_text: return [{"d": [1, 2, 3, 4, 5], "f": f, "t": t} for f, t in H]
    return []

ART = r"(?:(?:de la|de l['’]|du|de|des|la|le|l['’])\s*)?"
def split_limits(lim):
    """'côté pair, du n°8 à l'avenue Léon Blum' → (side, from, to)；含门牌号或多段的不拆（返回 None 起止）"""
    if not lim: return "both", None, None
    side = "pair" if "côté pair" in lim else "impair" if "côté impair" in lim else "both"
    if re.search(r"\d|tron[cç]ons|;", lim): return side, None, None
    m = re.match(r"^(?:côté (?:pair|impair),\s*)?(?:de la|de l['’]|du|de|des)\s*(.+?)\s+(?:à la\b|à l['’]|au\b|à\b|jusqu['’]à la\b|jusqu['’]à\b)\s*(.+)$", lim.strip(), re.I)
    if not m: return side, None, None
    if re.search(r" à |,|\bcôté\b", m.group(1) + " " + m.group(2)): return side, None, None
    clean = lambda s: re.sub(r"^(?:la|le|l['’])\s*", "", s.strip(), flags=re.I)
    return side, clean(m.group(1)), clean(m.group(2))


def migrate(st, path):
    od = json.load(open(path, encoding="utf-8")); insee = od["insee"]
    st.put(f"communes/{insee}/orders/{os.path.basename(path)}", open(path, "rb").read(), "application/json")
    try:  # 原件 PDF 也存一份（站点拒绝脚本就算了）
        status, ctype, data = fetch.get(od["url"])
        if status == 200 and data[:5] == b"%PDF-": fetch.store(st, insee, od["url"], status, ctype, data)
    except Exception: pass
    st.query("INSERT OR IGNORE INTO communes (insee,name,dept,status) VALUES (?,?,?, 'pending')", (insee, od["ville"], insee[:2]))
    ways = osm.to_lines(osm.fetch_ways(insee))
    st.query("DELETE FROM segments WHERE insee=? AND agreement='manual'", (insee,))
    src = {"url": od["url"], "ref": od["ref"], "date": od["date"]}
    ruled_keys, ruled_cores = set(), set()
    n = {"verified": 0, "review": 0}
    for e in od["entries"]:
        fee, mx = ZONES[e["zone"]]; side, fr, to = split_limits(e.get("limits"))
        seg = {"street": e["street"], "side": side, "from_street": fr, "to_street": to, "limits_fr": e.get("limits") if not (fr and to) else None, "fee": fee, "zone": e["zone"], "max_minutes": mx,
               "hours": [] if e["zone"] in ("blanche", "rouge") or e.get("special") else sched(e.get("days")),
               "quote_fr": " · ".join(x for x in (QUOTE[e["zone"]], e.get("days"), e.get("limits")) if x)}
        status = "review" if e.get("special") else "verified"  # 市场商贩专用时段等特殊条款：待核实，不公开
        d = publish.add_segment(st, insee, seg, ways, src, "manual", status)
        n[d["status"]] += 1; ruled_keys.add(key(e["street"])); ruled_cores.add(core(e["street"]))
    inf = publish.add_inferred(st, insee, ways, ruled_keys, ruled_cores, src) if od.get("note", "").find("absentes") >= 0 else 0
    st.query("UPDATE communes SET status='published', exhaustive=1, published_at=?, next_review_at=?, updated_at=? WHERE insee=?",
             (publish.now(), time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + 365 * 86400)), publish.now(), insee))
    miss = st.query("SELECT COUNT(DISTINCT street) n FROM segments WHERE insee=? AND agreement='manual' AND status='review' AND geom_status='none'", (insee,))[0]["n"]
    print(f"{insee}: 迁入 {n['verified']} 条分段（待核实 {n['review']}，其中 OSM 对不上的街 {miss} 条），名单外推断 {inf} 段")


if __name__ == "__main__":
    if not cf.configured(): print("缺少 Cloudflare 凭据，跳过迁移。"); sys.exit(0)
    d = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data/street_orders")
    st = cf.Store()
    for fn in sorted(os.listdir(d)):
        if fn.endswith(".json"): migrate(st, os.path.join(d, fn))
