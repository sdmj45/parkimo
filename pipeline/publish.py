"""写 segments 表：几何匹配 OSM → 三语说明 → 入库。"""
import json, time
import osm, render
from names import key, core


def now(): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())


def add_segment(st, insee, seg, ways, source, agreement="both", status="verified", kind="rule"):
    """seg: 字段名同 segments 表（hours 为列表）。返回写入后的 dict。"""
    lines, gs, partial = osm.locate(ways, seg) if seg["street"] and ways is not None else (None, "none", 0)
    if gs == "none" and status == "verified": status = "review"  # OSM 里找不到这条街：不公开，进待核实
    d = {**seg, "partial": partial, "geom_status": gs, "status": status}
    tx = render.render_all(d)
    lat = lon = ln = None
    if lines: lat, lon = osm.center(lines); ln = round(sum(osm.length(l) for l in lines))
    st.query("""INSERT INTO segments (insee,street,side,from_street,to_street,limits_fr,fee,zone,max_minutes,hours,price_note,text_fr,text_en,text_zh,quote_fr,source_url,source_ref,source_date,
                geom,geom_status,partial,kind,agreement,status,checked_at,lat,lon,length_m) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)""",
             (insee, seg["street"], seg.get("side", "both"), seg.get("from_street"), seg.get("to_street"), seg.get("limits_fr"), seg["fee"], seg.get("zone"), seg.get("max_minutes"),
              json.dumps(seg.get("hours") or []), seg.get("price_note"), tx["fr"], tx["en"], tx["zh"], seg.get("quote_fr"), source.get("url"), source.get("ref"), source.get("date"),
              json.dumps(lines) if lines else None, gs, partial, kind, agreement, status, now(), lat, lon, ln))
    return d


def add_inferred(st, insee, ways, ruled_keys, ruled_cores, source):
    """名单外的居住类道路 → infer 记录（仅 exhaustive 市镇）。名字核心相同但类型词不同的不推断。"""
    n = 0
    for k, w in ways.items():
        if k in ruled_keys or core(w["name"]) in ruled_cores or w["private"] or not (w["hw"] & osm.INFER_HW): continue
        first = k.split(" ")[0] if k else ""
        if first in osm.PRIVATE_NAME: continue
        for ln in [osm.simplify(l) for l in osm.chain(w["lines"])]:
            if osm.length(ln) < 8: continue
            lat, lon = osm.center([ln]); n += 1
            st.query("INSERT INTO segments (insee,street,fee,geom,geom_status,kind,agreement,status,checked_at,lat,lon,length_m,source_url,source_ref,source_date) VALUES (?,?, 'free', ?, 'full','infer','manual','verified',?,?,?,?,?,?,?)",
                     (insee, w["name"], json.dumps([ln]), now(), lat, lon, round(osm.length(ln)), source.get("url"), source.get("ref"), source.get("date")))
    return n
