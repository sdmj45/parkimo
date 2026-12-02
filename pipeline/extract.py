"""交给 Gemini 和 Groq 分别提取分段规则（相同提示词、相同 JSON 结构），再由 crosscheck 比对。"""
from llm import parse_json, QuotaExhausted
from names import norm_text, key

PROMPT = """Extrais les règles de stationnement SUR VOIRIE de ce texte officiel (arrêté du maire ou page de la commune de {name}).
Réponds UNIQUEMENT en JSON : {{"exhaustive":true|false|null,"segments":[…]}}.
Chaque élément de "segments" décrit UNE règle pour UNE voie (ou un tronçon / un côté d'une voie) :
{{"street":"nom de la voie tel qu'écrit","side":"both|pair|impair","from":"voie ou repère de début ou null","to":"voie ou repère de fin ou null","limits":"texte exact de la limitation (tronçon, numéros, côté) ou null","fee":"paid|free","zone":"couleur ou nom de zone ou null","max_minutes":durée maximale en minutes ou null,"schedule":[{{"days":[1..7 avec 1=lundi],"from":"HH:MM","to":"HH:MM"}}],"quote":"extrait EXACT du texte (≤200 caractères) qui justifie la règle"}}
Règles strictes :
- fee="paid" seulement si le texte dit payant / à durée limitée avec redevance ; "free" seulement si le texte dit explicitement gratuit ou en zone bleue/blanche sans redevance. Si tu hésites, n'inclus PAS la voie.
- Ne mets que des voies explicitement nommées dans le texte. N'invente aucun horaire, aucune durée : null si absent.
- "exhaustive":true seulement si le texte dit que les voies non listées ne sont pas soumises à ce stationnement ; sinon null.
- Ignore parkings en ouvrage, emplacements PMR/livraison/taxis, interdictions d'arrêt.
- Si le texte n'a aucune règle de stationnement sur voirie, renvoie {{"exhaustive":null,"segments":[]}}.
TEXTE :
{text}"""

SIDES = {"both", "pair", "impair"}


def clean(seg, text_norm):
    """校验单条；不合格返回 None（街名必须真的出现在原文里，quote 必须真是原文）"""
    if not isinstance(seg, dict) or not seg.get("street") or seg.get("fee") not in ("paid", "free"): return None
    k = key(seg["street"])
    if not k or k not in text_norm: return None  # 街名不在原文：可能是模型编的
    q = norm_text(seg.get("quote") or "")
    if not q or q not in text_norm: seg["quote"] = None  # 引文对不上原文：不采用引文（规则本身仍要两个模型一致才会发布）
    sched = []
    for s in seg.get("schedule") or []:
        try:
            d = sorted({int(x) for x in s["days"] if 1 <= int(x) <= 7}); f, t = str(s["from"]), str(s["to"])
            if d and len(f) == 5 and len(t) == 5 and f[2] == ":" and t[2] == ":": sched.append({"d": d, "f": f, "t": t})
        except (KeyError, TypeError, ValueError): pass
    try: mm = int(seg["max_minutes"]) if seg.get("max_minutes") is not None else None
    except (TypeError, ValueError): mm = None
    return {"street": seg["street"].strip(), "side": seg.get("side") if seg.get("side") in SIDES else "both", "from": (seg.get("from") or None), "to": (seg.get("to") or None),
            "limits": seg.get("limits") or None, "fee": seg["fee"], "zone": (seg.get("zone") or None) and str(seg["zone"]).strip().lower(), "max_minutes": mm, "hours": sched, "quote": seg.get("quote")}


def run_model(llm, model, c, chunk):
    prompt = PROMPT.format(name=c["name"], text=chunk)
    raw = llm.gemini(prompt)[0] if model == "gemini" else llm.github(prompt) if model == "github" else llm.cerebras(prompt) if model == "cerebras" else llm.cfai(prompt) if model == "cfai" else llm.groq(prompt, "groq2" if model == "groq2" else "groq")
    j = parse_json(raw)
    if not isinstance(j, dict):  # 该模型这次没给出 JSON（空回复/限流文本）：当天不再用它，交给 run.py 换一对模型
        llm.dead.add(model); raise QuotaExhausted(f"{model} 返回不是 JSON")
    tn = norm_text(chunk)
    raw_n = len(j.get("segments") or []); kept = [s for s in (clean(x, tn) for x in (j.get("segments") or [])) if s]
    print(f"      {model}：模型给出 {raw_n} 条，校验后留 {len(kept)} 条")  # 只打印数量
    return kept, j.get("exhaustive")
