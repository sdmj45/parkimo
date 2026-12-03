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
            f["_before"] = f.get("f")  # 临时字段，写文件前由 pop_trace 移走
            if o.get("status") == "review":
                f.pop("f", None)
            elif o.get("fee") in ("paid", "free"):
                f["f"] = o["fee"]
                f.pop("i", None)  # 推断层（i=1，灰色"可能免费，待核实"）一旦人工确认就不再是推断，否则前台仍按推断层画灰线
            else:
                continue
            f["ov"] = 1; n += 1
    return n


def shape(f):
    return "line" if f.get("g") else "poly" if f.get("pg") else "point"


def trace_feature_overrides(cells, ovs):
    """诊断日志：每条后台修改命中了哪个要素（类型/街名/形状/修改前后），以及同格内同街名的其他要素（可能叠在上面）。不含敏感信息。"""
    ids = {o["fid"] for o in ovs}
    seen = set()
    out = []
    for cell, fs in cells.items():
        for f in fs:
            if f.get("id") in ids:
                seen.add(f["id"])
                near = [(g["id"], g.get("f"), shape(g)) for g in fs if g is not f and g.get("a") and g.get("a") == f.get("a")][:6]
                out.append(f"  {f['id']} cell={cell} a={f.get('a')!r} p={f.get('p')} {shape(f)} {f.get('_before')}→{f.get('f')} i={f.get('i')} pt={f.get('pt')} ov={f.get('ov')} 同街其他要素={near}")
    for fid in sorted(ids - seen): out.append(f"  {fid} 未在任何图层格子里找到（id 对不上）")
    return out


def pop_trace(cells):
    for fs in cells.values():
        for f in fs: f.pop("_before", None)
