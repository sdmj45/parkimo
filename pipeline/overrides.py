"""管理员覆盖层：把 segment_overrides 叠加到 segments 行上（纯函数，便于测试）。"""
FIELDS = ("fee", "price_note", "zone", "max_minutes", "source_url", "status")


def key(r):
    return (r["insee"], r["street"], r.get("side") or "both", r.get("from_street") or "")


def apply_overrides(rows, overrides):
    """返回新的行列表：叠加覆盖字段；parking='no' 的行被剔除；被覆盖的行 agreement 记为 admin。"""
    ov = {key(o): o for o in overrides}
    out = []
    for r in rows:
        o = ov.get(key(r))
        if not o:
            out.append(r); continue
        if o.get("parking") == "no": continue
        r = dict(r)
        for f in FIELDS:
            if o.get(f) not in (None, ""): r[f] = o[f]
        r["agreement"] = "admin"
        out.append(r)
    return out


def apply_feature_overrides(cells, ovs):
    """把后台对任意街段图层要素（按要素 id）的修改叠加到图层格子上（就地修改）。
    status='review' → 去掉收费信息（前台显示为灰色"待核实"）；否则 fee 为 paid/free 时改写。被改的要素加 ov=1。返回改动数。"""
    m = {o["fid"]: o for o in ovs}
    n = 0
    for fs in cells.values():
        for f in fs:
            o = m.get(f.get("id"))
            if not o: continue
            if o.get("status") == "review":
                f.pop("f", None)
            elif o.get("fee") in ("paid", "free"):
                f["f"] = o["fee"]
            else:
                continue
            f["ov"] = 1; n += 1
    return n
