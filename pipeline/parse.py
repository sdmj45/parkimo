"""R2 里的原始文件 → 文本（pdftotext -layout / HTML 去标签）→ 按条款切块。"""
import shutil, re, subprocess, tempfile, os
from html.parser import HTMLParser

KEEP = re.compile(r"stationnement|payant|gratuit|zone|arr[eê]t|tarif|rue |avenue|boulevard|place ", re.I)


class Strip(HTMLParser):
    def __init__(self): super().__init__(); self.t = []; self.skip = 0
    def handle_starttag(self, tag, a):
        if tag in ("script", "style", "noscript", "nav", "footer"): self.skip += 1
        if tag in ("p", "br", "li", "tr", "h1", "h2", "h3", "h4", "div"): self.t.append("\n")
    def handle_endtag(self, tag):
        if tag in ("script", "style", "noscript", "nav", "footer") and self.skip: self.skip -= 1
    def handle_data(self, d):
        if not self.skip: self.t.append(d)


OCR_PAGES = 12


def ocr_pdf(path, d):
    """扫描版 PDF 没有文字层：pdftoppm 转图（前 OCR_PAGES 页）+ tesseract 法语 OCR。免费、在流水线机器本地跑，不占任何 API 额度。没装 tesseract 就返回空。"""
    if not shutil.which("tesseract"): return ""
    try:
        subprocess.run(["pdftoppm", "-r", "200", "-gray", "-l", str(OCR_PAGES), "-png", path, os.path.join(d, "pg")], capture_output=True, timeout=300)
        out = []
        for f in sorted(x for x in os.listdir(d) if x.startswith("pg") and x.endswith(".png")):
            r = subprocess.run(["tesseract", os.path.join(d, f), "-", "-l", "fra", "--psm", "6"], capture_output=True, timeout=120)
            out.append(r.stdout.decode("utf-8", "ignore"))
        return "\n".join(out)
    except Exception: return ""


def to_text(data: bytes, pdf: bool) -> str:
    if pdf:
        with tempfile.TemporaryDirectory() as d:
            p = os.path.join(d, "in.pdf"); open(p, "wb").write(data)
            r = subprocess.run(["pdftotext", "-layout", p, "-"], capture_output=True, timeout=120)
            txt = r.stdout.decode("utf-8", "ignore")
            return txt if len(txt.strip()) >= 200 else ocr_pdf(p, d) or txt
    s = Strip(); s.feed(data.decode("utf-8", "ignore"))
    return re.sub(r"\n\s*\n+", "\n", re.sub(r"[ \t]+", " ", "".join(s.t)))


PARK_CORE = re.compile(r"stationnement|payant|gratuit|horodateur|zone (?:bleue|verte|orange|rouge|jaune)|disque|tarif|parcm[eè]tre|r[eé]sident", re.I)
STREET = re.compile(r"\b(?:rue|avenue|boulevard|all[eé]e|quai|impasse|chemin|route|square|place|passage|villa|cours)\s+(?:d[eu']|de la|des|l')?\s*[A-ZÉÈ][\w'’-]+", re.I)


def chunks(text, size=9000, limit=12, stats=None):
    """先按 "Article N" 切；仍太长再按行硬切。只保留和停车相关的块，每块带上文件开头 600 字（含 arrêté 编号/日期）。"""
    head = text[:600]
    parts = re.split(r"(?=^\s*(?:ARTICLE|Article)\s+\d+)", text, flags=re.M) if re.search(r"^\s*(?:ARTICLE|Article)\s+\d+", text, re.M) else [text]
    out, cur = [], ""
    for p in parts:
        if len(cur) + len(p) > size and cur: out.append(cur); cur = ""
        while len(p) > size:
            cut = p.rfind("\n", 0, size) or size
            out.append(p[:cut]); p = p[cut:]
        cur += p
    if cur.strip(): out.append(cur)
    sc = []  # 只留“停车词≥2 且 街名≥3”的块；按停车词密度取前 limit 块，再按原文顺序返回，避免整本公报把额度耗在无关块上
    for i, c in enumerate(out):
        k, st = len(PARK_CORE.findall(c)), len(STREET.findall(c))
        if k >= 2 and st >= 3: sc.append((k * st / max(len(c), 1), i))
    if stats is not None: stats.update(total=len(out), park=sum(1 for c in out if PARK_CORE.search(c)), street=sum(1 for c in out if len(STREET.findall(c)) >= 3), passed=len(sc))
    keep = sorted(i for _, i in sorted(sc, reverse=True)[:limit])
    return [(head if i else "") + out[i] for i in keep]


def zone_chunks(text, size=6000, limit=3):
    """市镇级区域信息用：不要求街名，要求停车词≥3 且出现 € 或“payant/tarif”；按停车词+€ 数排序取前 limit 块。返回 [(score, chunk)]"""
    out = [text[i:i + size] for i in range(0, len(text), size)]
    sc = []
    for c in out:
        k, e = len(PARK_CORE.findall(c)), len(re.findall(r"€|euros?\b", c, re.I))
        if k >= 3 and e >= 1: sc.append((k + 2 * e, c))
    return sorted(sc, key=lambda x: -x[0])[:limit]


def ref_and_date(text):
    """从原文开头抓 arrêté 编号和日期（找不到就 None，不猜）"""
    h = text[:3000]
    m = re.search(r"(?:arr[eê]t[eé]\s*(?:n[°o]|n\s*°)?\s*|n[°o]\s*)([A-Z]{0,3}\s?\d{2,4}[/\-_ ]\d{1,4}(?:[/\-_ ]\d{1,5})?)", h, re.I)
    d = re.search(r"(\d{1,2})(?:er)?\s+(janvier|f[ée]vrier|mars|avril|mai|juin|juillet|ao[uû]t|septembre|octobre|novembre|d[ée]cembre)\s+(20\d\d)", h, re.I)
    mon = {"janvier": 1, "fevrier": 2, "février": 2, "mars": 3, "avril": 4, "mai": 5, "juin": 6, "juillet": 7, "aout": 8, "août": 8, "septembre": 9, "octobre": 10, "novembre": 11, "decembre": 12, "décembre": 12}
    date = f"{d.group(3)}-{mon[d.group(2).lower()]:02d}-{int(d.group(1)):02d}" if d else None
    return (m.group(1).strip() if m else None), date
