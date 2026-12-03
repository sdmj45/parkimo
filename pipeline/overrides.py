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
