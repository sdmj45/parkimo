"""街道名规范化（与 scripts/build_zone_streets.py 的 key/core 同一套规则）。"""
import re, unicodedata

TYPES = {"rue", "avenue", "boulevard", "place", "allee", "villa", "square", "chemin", "impasse", "ruelle", "contre", "cite", "passage", "voie", "route", "quai", "cours", "sentier", "esplanade", "parvis", "mail"}
STOP = {"de", "du", "des", "la", "le", "les", "l", "d", "et", "sur", "aux", "au", "en"}


def toks(name):
    t = unicodedata.normalize("NFKD", (name or "").lower()).encode("ascii", "ignore").decode()
    out = []
    for w in re.findall(r"[a-z0-9]+", t):
        w = {"onze": "11", "saint": "st", "sainte": "ste", "general": "gal", "marechal": "mal", "docteur": "dr"}.get(w, w)
        if w not in STOP: out.append(w)
    return out


def key(name): return " ".join(toks(name))
def core(name): return " ".join(w for w in toks(name) if w not in TYPES)
def norm_text(s): return " ".join(toks(s))
