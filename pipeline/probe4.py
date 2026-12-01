#!/usr/bin/env python3
"""PDF 地图配准可行性：对已下载的 PDF，找出"图片页"（没有文字层），OCR 后统计能对上 OSM 街名的标签数量。
标签多（≥8 条不同街名）才可能做仿射配准；日志只打印数量，不打印街名。"""
import os, re, subprocess, sys, tempfile

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cf, osm
from names import key, core, norm_text


def pages(path):
    r = subprocess.run(["pdfinfo", path], capture_output=True, text=True, timeout=60)
    m = re.search(r"Pages:\s+(\d+)", r.stdout); return int(m.group(1)) if m else 0


def main():
    st = cf.Store()
    cs = st.query("SELECT DISTINCT c.insee FROM communes c JOIN documents d ON d.insee=c.insee WHERE c.dept='92' AND d.kind='pdf' AND d.status='ok' ORDER BY c.insee")
    print(f"有 PDF 的市镇：{len(cs)}")
    tot = {"docs": 0, "img_pages": 0, "maps": 0}
    for c in cs:
        insee = c["insee"]
        try: names = {n for n in (osm.to_lines(osm.fetch_ways(insee)) or {}) if len(n) >= 6}
        except Exception: print(f"  {insee}：OSM 街名取失败"); continue
        keys = {core(n) for n in names if len(core(n)) >= 5}
        docs = st.query("SELECT r2_key FROM documents WHERE insee=? AND kind='pdf' AND status='ok' ORDER BY id DESC LIMIT 3", (insee,))
        img_pages = 0; matched = set(); best = 0
        for d in docs:
            tot["docs"] += 1
            with tempfile.TemporaryDirectory() as t:
                p = os.path.join(t, "in.pdf"); open(p, "wb").write(st.get(d["r2_key"]))
                n = min(pages(p), 8)
                for pg in range(1, n + 1):
                    tx = subprocess.run(["pdftotext", "-f", str(pg), "-l", str(pg), p, "-"], capture_output=True, text=True, timeout=60).stdout
                    if len(tx.strip()) >= 150: continue  # 有文字层的页走文字提取，不在此测
                    img_pages += 1
                    subprocess.run(["pdftoppm", "-r", "220", "-gray", "-f", str(pg), "-l", str(pg), "-png", p, os.path.join(t, "pg")], capture_output=True, timeout=120)
                    for f in [x for x in os.listdir(t) if x.startswith("pg")]:
                        o = subprocess.run(["tesseract", os.path.join(t, f), "-", "-l", "fra", "--psm", "11"], capture_output=True, text=True, timeout=180).stdout
                        os.remove(os.path.join(t, f))
                        nt = " " + norm_text(o) + " "
                        hit = {k for k in keys if f" {k} " in nt}
                        matched |= hit; best = max(best, len(hit))
        tot["img_pages"] += img_pages; tot["maps"] += best >= 8
        print(f"  {insee}：PDF {len(docs)} 份，图片页 {img_pages}，OCR 对上 OSM 街名 {len(matched)} 条（单页最多 {best}）")
    print(f"汇总：PDF {tot['docs']} 份，图片页 {tot['img_pages']}，单页对上 ≥8 条街名的市镇 {tot['maps']}/{len(cs)}")
    return 0


if __name__ == "__main__": sys.exit(main())
