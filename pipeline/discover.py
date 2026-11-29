"""用 Gemini + Google 搜索找各市镇的路边停车规则页面和市长令（arrêté）。只收 URL，真伪由 fetch 阶段验证（能打开、正文提到该市镇和 stationnement）。"""
import re, urllib.parse
from llm import parse_json

PROMPT = """Tu aides à recenser les règles officielles de stationnement sur voirie (payant / gratuit / zones / durées) de la commune de {name} (code INSEE {insee}, département {dept}, France).
Cherche sur le web et donne les pages ou documents OFFICIELS : site de la commune (ou de sa régie / délégataire officiel), pages « stationnement », « stationnement payant », « zones et tarifs », arrêtés du maire (PDF) réglementant le stationnement.
Réponds UNIQUEMENT en JSON : {{"pages":[{{"url":"https://…","kind":"page|arrete","title":"…"}}],"note":"…"}}.
Règles : au plus 6 URL ; seulement des URL que tu as réellement vues dans les résultats de recherche ; pas de site tiers (Yespark, Parkopedia, etc.) ; si rien de fiable, renvoie "pages":[]. N'invente jamais d'URL."""

BAD_HOST = ("yespark", "parkopedia", "zenpark", "onepark", "facebook", "wikipedia", "youtube", "pagesjaunes", "vertexaisearch", "google.")


def discover(llm, c):
    text, titles = llm.gemini(PROMPT.format(name=c["name"], insee=c["insee"], dept=c["dept"]), search=True)
    j = parse_json(text)
    raw = len((j or {}).get("pages") or []) if isinstance(j, dict) else -1
    print(f"  搜索诊断 {c['insee']}：回复 {len(text)} 字，JSON {'解析成功' if j else '解析失败'}，模型给出网址 {raw} 个，搜索引用 {len(titles)} 条")  # 只打印数量
    j = j or {}
    pages = []
    for p in (j.get("pages") or [])[:6]:
        u = (p.get("url") or "").strip()
        h = urllib.parse.urlparse(u)
        if h.scheme not in ("http", "https") or not h.netloc or any(b in h.netloc for b in BAD_HOST): continue
        pages.append({"url": u, "kind": "arrete" if p.get("kind") == "arrete" or u.lower().endswith(".pdf") else "page", "title": (p.get("title") or "")[:120]})
    return pages
