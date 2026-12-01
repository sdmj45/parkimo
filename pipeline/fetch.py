"""下载候选页面/PDF，原样存入 R2（communes/<INSEE>/<日期>/<sha>.<ext>），记录进 documents 表。
合规：先看 robots.txt，限速（同主机 ≥3 秒），明确的 User-Agent；遇到 403/验证页/Cloudflare 挑战不绕过，标记 blocked 进人工清单。"""
import hashlib, re, time, urllib.error, urllib.parse, urllib.request, urllib.robotparser
from html.parser import HTMLParser

UA = "parkimo-pipeline/1.0 (+https://github.com/sdmj45/parkimo; open parking data research)"
MAX_BYTES = 25 * 1024 * 1024
_last, _robots = {}, {}
CHALLENGE = re.compile(rb"just a moment|cf-chl|cf-browser-verification|enable javascript and cookies|verification (?:en cours|requise)|attention required", re.I)


class Links(HTMLParser):
    def __init__(self): super().__init__(); self.urls = []
    def handle_starttag(self, tag, attrs):
        if tag == "a":
            for k, v in attrs:
                if k == "href" and v: self.urls.append(v)


def allowed(url):
    h = urllib.parse.urlparse(url); base = f"{h.scheme}://{h.netloc}"
    rp = _robots.get(base)
    if rp is None:
        rp = urllib.robotparser.RobotFileParser()
        try:
            req = urllib.request.Request(base + "/robots.txt", headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=20) as r: rp.parse(r.read().decode("utf-8", "ignore").splitlines())
        except urllib.error.HTTPError as e:
            rp.parse([] if e.code in (404, 410) else ["User-agent: *", "Disallow: /"])
        except Exception: rp.parse([])  # 读不到 robots.txt：按无限制处理，但仍限速
        _robots[base] = rp
    return rp.can_fetch(UA, url)


def get(url):
    """返回 (status, content_type, bytes)；status 0=网络错误，-1=robots 禁止"""
    if not allowed(url): return -1, "", b""
    host = urllib.parse.urlparse(url).netloc
    wait = 3 - (time.time() - _last.get(host, 0))
    if wait > 0: time.sleep(wait)
    _last[host] = time.time()
    try:
        with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA, "Accept-Language": "fr"}), timeout=60) as r:
            buf, t0 = b"", time.time()  # 慢速"滴灌"的站点会让 read 永远不返回：总耗时超过 90 秒就放弃
            while len(buf) < MAX_BYTES and time.time() - t0 < 90:
                part = r.read(65536)
                if not part: break
                buf += part
            if time.time() - t0 >= 90: return 0, "", b""
            return r.status, r.headers.get("Content-Type", ""), buf[:MAX_BYTES]
    except urllib.error.HTTPError as e: return e.code, "", b""
    except Exception: return 0, "", b""


def pdf_links(html, base, name):
    p = Links(); p.feed(html.decode("utf-8", "ignore"))
    out = []
    for u in p.urls:
        full = urllib.parse.urljoin(base, u.split("#")[0])
        if full.lower().split("?")[0].endswith(".pdf") and re.search(r"stationn|arret|arrêt|tarif|zone|parking|payant", urllib.parse.unquote(full), re.I) and full not in out: out.append(full)
    return out[:4]


PARK = re.compile(r"stationn|parking|parcm|horodateur|zone[- ]?(?:verte|bleue|orange|rouge)", re.I)


def raa_links(html, base):
    """行政公告集（RAA）列表页：按链接文字+地址挑出停车相关的单独文件（PDF 或页面）；另返回翻页/按年月的子列表页。"""
    from discover import _A
    p = _A(); p.feed(html.decode("utf-8", "ignore"))
    docs, subs = [], []
    for h, t in p.out:
        full = urllib.parse.urljoin(base, h.split("#")[0]); txt = urllib.parse.unquote(full) + " " + t
        if urllib.parse.urlparse(full).netloc.replace("www.", "") != urllib.parse.urlparse(base).netloc.replace("www.", ""): continue
        if PARK.search(txt) and full not in docs: docs.append(full)
        elif re.search(r"page=\d|/page/\d|suivant|next|20\d\d", txt, re.I) and not full.lower().split("?")[0].endswith(".pdf") and full not in subs: subs.append(full)
    return docs[:12], subs[:3]


def store(st, insee, url, status, ctype, data):
    """存一份文档；返回 (blocked?, doc_id)"""
    now = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    if status != 200 or not data:
        st.query("INSERT INTO documents (insee,url,kind,http_status,fetched_at,status) VALUES (?,?,?,?,?,?)", (insee, url, None, status, now, "blocked" if status in (-1, 401, 403, 429) else "error"))
        return None
    if CHALLENGE.search(data[:6000]) and b"stationnement" not in data[:200000].lower():
        st.query("INSERT INTO documents (insee,url,kind,http_status,fetched_at,status) VALUES (?,?,?,?,?,?)", (insee, url, None, status, now, "blocked"))
        return None
    pdf = data[:5] == b"%PDF-" or "pdf" in ctype.lower()
    sha = hashlib.sha256(data).hexdigest()
    key = f"communes/{insee}/{time.strftime('%Y-%m-%d', time.gmtime())}/{sha[:16]}.{'pdf' if pdf else 'html'}"
    if not st.query("SELECT 1 FROM documents WHERE insee=? AND url=? AND sha256=?", (insee, url, sha)):
        st.put(key, data, "application/pdf" if pdf else "text/html; charset=utf-8")
        st.query("INSERT INTO documents (insee,url,kind,r2_key,sha256,bytes,http_status,fetched_at,status) VALUES (?,?,?,?,?,?,?,?, 'ok')", (insee, url, "pdf" if pdf else "html", key, sha, len(data), status, now))
    return key, pdf, data


def fetch_commune(st, c, pages):
    """下载候选页面 + 页面里的相关 PDF。返回 (成功文档数, 被拦数)"""
    ok = blocked = 0
    queue = [(p["url"], p["kind"]) for p in pages]; seen = set(); raa_budget = 3
    while queue and len(seen) < 16:
        url, kind = queue.pop(0)
        if url in seen: continue
        seen.add(url)
        status, ctype, data = get(url)
        r = store(st, c["insee"], url, status, ctype, data)
        if not r:
            blocked += 1; continue
        key, pdf, body = r
        if kind == "raa" and not pdf:  # 公告集列表页：不要求正文提到停车，只从中挑相关文件
            docs, subs = raa_links(body, url)
            queue += [(u, "arrete") for u in docs]
            if raa_budget > 0: queue += [(u, "raa") for u in subs]; raa_budget -= 1
            continue
        # 正文必须提到该市镇名或 stationnement，否则当作无关页面（模型可能给错链接）
        from names import norm_text
        low = body[:400000].decode("utf-8", "ignore") if not pdf else ""
        if not pdf and not (norm_text(c["name"]) in norm_text(low[:200000]) and "stationnement" in low.lower()):
            st.query("UPDATE documents SET status='error' WHERE r2_key=? AND insee=?", (key, c["insee"])); continue
        ok += 1
        if not pdf: queue += [(u, "arrete") for u in pdf_links(body, url, c["name"])]
    return ok, blocked
