"""用 Gemini + Google 搜索找各市镇的路边停车规则页面和市长令（arrêté）。只收 URL，真伪由 fetch 阶段验证（能打开、正文提到该市镇和 stationnement）。"""
import json, re, urllib.parse, urllib.request
from html.parser import HTMLParser
from llm import parse_json

PROMPT = """Tu aides à recenser les règles officielles de stationnement sur voirie (payant / gratuit / zones / durées) de la commune de {name} (code INSEE {insee}, département {dept}, France).
Cherche sur le web et donne les pages ou documents OFFICIELS : site de la commune (ou de sa régie / délégataire officiel), pages « stationnement », « stationnement payant », « zones et tarifs », arrêtés du maire (PDF) réglementant le stationnement.
Réponds UNIQUEMENT en JSON : {{"pages":[{{"url":"https://…","kind":"page|arrete","title":"…"}}],"note":"…"}}.
Règles : au plus 6 URL ; seulement des URL que tu as réellement vues dans les résultats de recherche ; pas de site tiers (Yespark, Parkopedia, etc.) ; si rien de fiable, renvoie "pages":[]. N'invente jamais d'URL."""

BAD_HOST = ("yespark", "parkopedia", "zenpark", "onepark", "facebook", "wikipedia", "youtube", "pagesjaunes", "vertexaisearch", "google.")


KEY = re.compile(r"stationnement|parking|parcm|zone[- ]?(?:verte|bleue|orange|rouge)|horodateur|arr[eê]t[eé]", re.I)
RAA = re.compile(r"recueil\s+des\s+actes|actes\s+administratifs|\braa\b|arr[eê]t[eé]s?\s+(?:municipaux|du\s+maire)|publication\s+des\s+actes", re.I)
UA = "parkimo-pipeline/1.0 (+https://github.com/sdmj45/parkimo; open parking data research)"


class _A(HTMLParser):
    def __init__(self): super().__init__(); self.out = []; self.h = None; self.t = ""
    def handle_starttag(self, tag, attrs):
        if tag == "a": self.h = dict(attrs).get("href"); self.t = ""
    def handle_data(self, d):
        if self.h is not None: self.t += d
    def handle_endtag(self, tag):
        if tag == "a" and self.h: self.out.append((self.h, " ".join(self.t.split()))); self.h = None


def _json(url, headers=None):
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA, **(headers or {})}), timeout=40) as r: return json.loads(r.read())
    except Exception: return None


def official_site(c):
    """市政府官网：先查 service-public 目录，再查 Wikidata（P374=INSEE，P856=官网）。只用公开开放接口。"""
    q = urllib.parse.urlencode({"where": f'code_insee_commune="{c["insee"]}" and nom like "Mairie"', "select": "site_internet", "limit": 5})
    j = _json("https://api-lannuaire.service-public.fr/api/explore/v2.1/catalog/datasets/api-lannuaire-administration/records?" + q) or {}
    for r in j.get("results", []):
        try: u = json.loads(r.get("site_internet") or "[]")[0].get("valeur")
        except Exception: u = None
        if u and u.startswith("http"): return u
    j = _json("https://query.wikidata.org/sparql?" + urllib.parse.urlencode({"query": f'SELECT ?w WHERE {{ ?c wdt:P374 "{c["insee"]}"; wdt:P856 ?w }} LIMIT 1'}), {"Accept": "application/sparql-results+json"}) or {}
    b = (j.get("results") or {}).get("bindings") or []
    return b[0]["w"]["value"] if b else None


def site_links(url):
    import fetch
    st, ct, data = fetch.get(url)
    if st != 200 or b"html" not in ct.lower().encode(): return []
    p = _A(); p.feed(data.decode("utf-8", "ignore"))
    return [(urllib.parse.urljoin(url, h.split("#")[0]), t) for h, t in p.out if h and not h.startswith(("mailto:", "tel:", "javascript:"))]


def discover_site(c):
    """不用搜索模型：从官网首页出发，按链接文字/地址里的 stationnement 等关键词爬两层（总请求数有上限）"""
    home = official_site(c)
    if not home: return [], None
    host = urllib.parse.urlparse(home).netloc.replace("www.", "")
    import time; t0 = time.time()
    seen, found, queue, n = set(), {}, [home], 0
    for depth in range(2):
        nxt = []
        for u in queue:
            if n >= 10 or time.time() - t0 > 120: break
            n += 1
            for l, t in site_links(u):
                h = urllib.parse.urlparse(l)
                if l in seen or host.split(".")[-2:] != h.netloc.replace("www.", "").split(".")[-2:] or any(b in h.netloc for b in BAD_HOST): continue
                seen.add(l)
                if RAA.search(urllib.parse.unquote(l) + " " + t) and not l.lower().split("?")[0].endswith(".pdf"):
                    found.setdefault(l, {"url": l, "kind": "raa", "title": t[:120]}); nxt.append(l)  # 行政公告集入口：fetch 阶段从里面挑停车相关的单独市长令
                elif KEY.search(urllib.parse.unquote(l) + " " + t):
                    found[l] = {"url": l, "kind": "arrete" if l.lower().split("?")[0].endswith(".pdf") else "page", "title": t[:120]}
                    if not l.lower().split("?")[0].endswith(".pdf"): nxt.append(l)
        queue = nxt[:4]
    allp = sorted(found.values(), key=lambda p: (p["kind"] != "page", len(p["url"])))
    raa = [p for p in allp if p["kind"] == "raa"][:2]  # 公告集入口单独留名额，不挤掉停车页面
    return ([p for p in allp if p["kind"] != "raa"][:5] + raa)[:7], home


def discover(llm, c):
    pages, home = discover_site(c)
    print(f"  官网发现 {c['insee']}：{'找到官网' if home else '没有官网地址'}，候选页面 {len(pages)} 个")
    if pages: return pages
    return discover_search(llm, c)


def discover_search(llm, c):
    from llm import QuotaExhausted
    if "gemini" in llm.dead: return []
    try: return _search(llm, c)
    except QuotaExhausted: return []  # 搜索额度没了：这个市镇记人工清单，不拖累其他市镇


def _search(llm, c):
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
