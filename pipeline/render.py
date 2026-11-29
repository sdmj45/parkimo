"""结构化字段 → 法/英/中三语说明（模板，不用 AI 翻译，避免胡编）。"""
ZONE = {  # 颜色分区名
    "violette": ("violette", "purple", "紫"), "orange": ("orange", "orange", "橙"), "verte": ("verte", "green", "绿"), "verte résidentielle": ("verte résidentielle", "green (residents)", "绿（居民）"),
    "blanche": ("blanche", "white", "白"), "rouge": ("rouge", "red", "红"), "bleue": ("bleue", "blue", "蓝"), "jaune": ("jaune", "yellow", "黄"), "rose": ("rose", "pink", "粉"),
    "marron": ("marron", "brown", "棕"), "grise": ("grise", "grey", "灰"), "beige": ("beige", "beige", "米色")}
DAYS_FR = ["lun", "mar", "mer", "jeu", "ven", "sam", "dim"]
DAYS_EN = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
DAYS_ZH = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"]


def _ranges(days):
    """[1,2,3,4,5,6] → [(1,6)]；[1,3] → [(1,1),(3,3)]"""
    d = sorted(set(days)); out = []
    for x in d:
        if out and out[-1][1] == x - 1: out[-1][1] = x
        else: out.append([x, x])
    return out


def _days(days, names, lang):
    parts = []
    for a, b in _ranges(days):
        if a == b: parts.append(names[a - 1])
        elif lang == "zh": parts.append(f"{names[a - 1]}至{names[b - 1]}")
        else: parts.append(f"{names[a - 1]}–{names[b - 1]}")
    return ("、" if lang == "zh" else ", ").join(parts)


def hours_text(sched, lang):
    """sched = [{d:[..], f:'09:00', t:'12:30'}, …]：相同星期合并时段"""
    if not sched: return ""
    groups = {}
    for s in sched: groups.setdefault(tuple(sorted(s["d"])), []).append(s)
    names = {"fr": DAYS_FR, "en": DAYS_EN, "zh": DAYS_ZH}[lang]
    out = []
    for d, ss in groups.items():
        def t(x):
            x = x[1:] if x.startswith("0") and x[1:2] != ":" else x
            return x.replace(":", "h") if lang == "fr" else x
        times = ", ".join(f"{t(s['f'])}–{t(s['t'])}" for s in ss)
        out.append(f"{_days(d, names, lang)} {times}")
    return " ; ".join(out) if lang != "zh" else "；".join(out)


def dur(m, lang):
    h, mm = divmod(m, 60)
    if lang == "zh": return (f"{h} 小时" if h else "") + (f"{mm} 分钟" if mm else "")
    return (f"{h} h" if h else "") + (f" {mm:02d}" if h and mm else f"{mm} min" if mm else "")


def render(seg, lang):
    """seg: dict（segments 表的字段，hours 已解析成列表）。返回一行说明。"""
    z = ZONE.get((seg.get("zone") or "").lower())
    zone = seg.get("zone")
    fee = seg.get("fee")
    W = {"fr": {"paid": "payant", "free": "gratuit", "zone": "Zone", "max": "limité à", "pair": "côté pair", "impair": "côté impair", "ft": "de", "to": "à", "only": "tronçon limité : voir l'original et la signalisation", "ln": ", "},
         "en": {"paid": "paid", "free": "free", "zone": "zone", "max": "max", "pair": "even-numbered side", "impair": "odd-numbered side", "ft": "from", "to": "to", "only": "part of the street only: see the French original and the signs", "ln": ", "},
         "zh": {"paid": "收费", "free": "免费", "zone": "区", "max": "最长", "pair": "双号侧", "impair": "单号侧", "ft": "从", "to": "到", "only": "仅限部分路段：详见法语原文，以现场标志为准", "ln": "，"}}[lang]
    bits = []
    if zone:
        zn = (z[{"fr": 0, "en": 1, "zh": 2}[lang]] if z else zone)
        head = {"fr": f"Zone {zn}", "en": f"{zn.capitalize()} zone", "zh": f"{zn}区" if z else f"{zn} 区"}[lang]
        bits.append(f"{head} : {W[fee]}" if lang == "fr" else f"{head}: {W[fee]}" if lang == "en" else f"{head}：{W[fee]}")
    else: bits.append(W[fee].capitalize() if lang != "zh" else W[fee])
    if seg.get("max_minutes"): bits.append(f"{W['max']} {dur(seg['max_minutes'], lang)}")
    h = hours_text(seg.get("hours") or [], lang)
    if h: bits.append(h)
    if seg.get("side") in ("pair", "impair"): bits.append(W[seg["side"]])
    if seg.get("from_street") and seg.get("to_street"): bits.append(f"{W['ft']} {seg['from_street']} {W['to']} {seg['to_street']}")
    elif seg.get("limits_fr") or seg.get("partial"): bits.append(W["only"] if lang != "fr" else (seg.get("limits_fr") or W["only"]))
    return W["ln"].join(bits)


def render_all(seg):
    return {l: render(seg, l) for l in ("fr", "en", "zh")}
