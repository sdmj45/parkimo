#!/usr/bin/env python3
"""流水线入口。用法：
  python3 -I pipeline/run.py --dept 92 [--limit 20] [--max-minutes 100] [--only 92002]
  python3 -I pipeline/run.py --report          # 只打印进度（计数 + 人工清单，不含数据内容）
状态机（communes.status）：pending → discovered → fetched → published；失败/被拦/无规则 → manual（人工清单）。
免费额度按日计数（usage 表）：用完当天就停，明天接着做；每个市镇一次只前进到做不完就保持原状态，下次继续。"""
import traceback, argparse, json, os, sys, time

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import cf, communes, discover, fetch, parse, extract, crosscheck, osm, publish
from llm import LLM, QuotaExhausted

MAX_DOCS, MAX_CHUNKS, MAX_TRIES = 8, 12, 3


def now(): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
def plus_days(n): return time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime(time.time() + n * 86400))
def setc(st, insee, **kw):
    kw["updated_at"] = now()
    st.query(f"UPDATE communes SET {', '.join(k + '=?' for k in kw)} WHERE insee=?", (*kw.values(), insee))
def manual(st, insee, reason): setc(st, insee, status="manual", manual_reason=reason)


def step_discover(st, llm, c):
    pages = discover.discover(llm, c)
    if not pages: return manual(st, c["insee"], "no_pages")
    setc(st, c["insee"], status="discovered", pages=json.dumps(pages), last_error=None)


def step_fetch(st, c):
    pages = json.loads(c["pages"] or "[]")
    ok, blocked = fetch.fetch_commune(st, c, pages)
    if ok: setc(st, c["insee"], status="fetched", last_error=None)
    else: manual(st, c["insee"], "blocked" if blocked else "unreadable")


def pick_models(llm, n):
    """双模型核对用哪两个：按 groq、cfai（Cloudflare Workers AI）、cerebras、github（GitHub Models）、gemini 的顺序，取额度够处理这个市镇的前两个"""
    ok = [m for m in ("groq", "groq2", "cfai", "cerebras", "github", "gemini") if m in llm.have and llm.left(m) >= n]
    if len(ok) < 2: raise QuotaExhausted("今日额度不够处理该市镇（可用模型不足两个）")
    return ok[0], ok[1]


def step_zones(llm, c, zc):
    """对最相关的 ≤3 块做区域提取，两个模型一致（zcross）才采用；返回去重后的 verified 区域"""
    zc = sorted(zc, key=lambda x: -x[0])[:3]
    while zc:
        m1, m2 = pick_models(llm, len(zc)); out = []
        try:
            for _, ch, src in zc:
                a = extract.run_zone_model(llm, m1, c, ch); b = extract.run_zone_model(llm, m2, c, ch)
                v, r = crosscheck.zcross(a, b)
                print(f"    区域块 {len(ch)} 字：{m1} {len(a)} 个，{m2} {len(b)} 个 → 一致 {len(v)}，待核实 {len(r)}")
                out += [{**x, "_src": src} for x in v]
            break
        except QuotaExhausted as e: print(f"  {m1}/{m2} 区域提取中途不可用（{str(e)[:60]}），换一对模型重做")
    seen, res = set(), []
    for z in out if zc else []:
        k = (z["zone"], z["fee"], z["price"] or "")
        if k not in seen: seen.add(k); res.append(z)
    return res


def save_zones(st, insee, zones, ways):
    st.query("DELETE FROM commune_zones WHERE insee=?", (insee,))
    if not zones: return
    pts = [p for o in (ways or {}).values() for ln in o["lines"] for p in ln]
    bb = (min(p[0] for p in pts), min(p[1] for p in pts), max(p[0] for p in pts), max(p[1] for p in pts)) if pts else (None,) * 4
    for z in zones:
        st.query("INSERT INTO commune_zones (insee, zone, fee, price_fr, hours_fr, quote_fr, source_url, source_ref, source_date, status, min_lon, min_lat, max_lon, max_lat, checked_at) VALUES (?,?,?,?,?,?,?,?,?,'verified',?,?,?,?,?)",
                 (insee, z["zone"], z["fee"], z["price"], z["hours"], z["quote"], z["_src"]["url"], z["_src"]["ref"], z["_src"]["date"], *bb, now()))


def step_extract(st, llm, c):
    insee = c["insee"]
    docs = st.query("SELECT * FROM documents WHERE insee=? AND status='ok' ORDER BY (kind='pdf') DESC, id DESC LIMIT ?", (insee, MAX_DOCS))
    ver, rev, ex, zc = [], [], [], []
    src = {}
    for d in docs:
        data = st.get(d["r2_key"]); text = parse.to_text(data, d["kind"] == "pdf")
        print(f"  文档诊断 {insee}：{'pdf' if d['kind'] == 'pdf' else '网页'}，正文 {len(text.strip())} 字")  # 只打印数量
        if len(text.strip()) < 200:  # 扫描件：pdftotext 取不到时 parse.to_text 已用 tesseract 本地 OCR；仍不足 200 字才交人工
            continue
        ref, date = parse.ref_and_date(text)
        stt = {}; cs = parse.chunks(text, stats=stt)[:MAX_CHUNKS]
        print(f"    预筛 {insee}：总块 {stt.get('total', 0)}，含停车词 {stt.get('park', 0)}，含≥3街名 {stt.get('street', 0)}，通过 {stt.get('passed', 0)}")  # 只打印数量
        zc += [(sc, ch, {"url": d["url"], "ref": ref, "date": date}) for sc, ch in parse.zone_chunks(text)]
        while True:  # 某个模型中途额度用完/不可用（llm.dead 记下）就重选一对再来；不足两个时 pick_models 抛 QuotaExhausted
            m1, m2 = pick_models(llm, len(cs)); dv, dr, dex = [], [], []
            try:
                for ch in cs:
                    a, ea = extract.run_model(llm, m1, c, ch); b, eb = extract.run_model(llm, m2, c, ch)
                    v, r = crosscheck.cross(a, b)
                    print(f"    块 {len(ch)} 字：{m1} {len(a)} 条，{m2} {len(b)} 条 → 一致 {len(v)}，待核实 {len(r)}")
                    for x in v + r: x["_src"] = {"url": d["url"], "ref": ref, "date": date}
                    dv += v; dr += r; dex += [ea is True and eb is True]
                break
            except QuotaExhausted as e: print(f"  {m1}/{m2} 中途不可用（{str(e)[:60]}），换一对模型重做这份文件")
        ver += dv; rev += dr; ex += dex
    zver = []
    if not ver:  # 没有任何已核对的街段：文档可能只写了收费区域和价格，另外提取“市镇级区域信息”
        try: zver = step_zones(llm, c, zc)
        except QuotaExhausted as e:
            if not rev: raise
            print(f"  区域提取额度不足（{str(e)[:40]}），跳过")
    if not ver and not rev and not zver: return manual(st, insee, "no_text_or_rules")
    ways = osm.to_lines(osm.fetch_ways(insee))
    save_zones(st, insee, zver, ways)
    st.query("DELETE FROM segments WHERE insee=? AND agreement='both'", (insee,))
    st.query("DELETE FROM segments WHERE insee=? AND kind='infer' AND agreement='both'", (insee,))
    ruled_keys, ruled_cores = set(), set()
    for lst, status in ((ver, "verified"), (rev, "review")):
        for s in lst:
            seg = {"street": s["street"], "side": s["side"], "from_street": s["from"], "to_street": s["to"], "limits_fr": s["limits"], "fee": s["fee"], "zone": s["zone"],
                   "max_minutes": s["max_minutes"], "hours": s["hours"], "quote_fr": s["quote"]}
            publish.add_segment(st, insee, seg, ways, s["_src"], "both", status)
            from names import key, core
            ruled_keys.add(key(s["street"])); ruled_cores.add(core(s["street"]))
    exhaustive = bool(ex) and all(ex)
    if exhaustive and ver: publish.add_inferred(st, insee, ways, ruled_keys, ruled_cores, ver[0]["_src"])
    setc(st, insee, status="published" if (ver or zver) else "manual", manual_reason=None if ver else ("zones_only" if zver else "no_agreement"), exhaustive=int(exhaustive), published_at=now(), next_review_at=plus_days(90), last_error=None)


def process(st, llm, c):
    s = c["status"]
    if s == "pending": step_discover(st, llm, c); c = st.query("SELECT * FROM communes WHERE insee=?", (c["insee"],))[0]; s = c["status"]
    if s == "discovered": step_fetch(st, c); c = st.query("SELECT * FROM communes WHERE insee=?", (c["insee"],))[0]; s = c["status"]
    if s == "fetched": step_extract(st, llm, c)


def report(st, dept=None):
    w, a = ("WHERE dept=?", (dept,)) if dept else ("", ())
    rows = st.query(f"SELECT status, COUNT(*) n FROM communes {w} GROUP BY status", a)
    print("进度：" + "，".join(f"{r['status']} {r['n']}" for r in rows))
    man = st.query(f"SELECT name, insee, manual_reason FROM communes {w + ' AND' if w else 'WHERE'} status='manual' ORDER BY name", a)
    if man: print("人工清单（市镇 / 原因代码）：" + "；".join(f"{m['name']}({m['manual_reason']})" for m in man))
    seg = st.query("SELECT status, COUNT(*) n FROM segments WHERE kind='rule' GROUP BY status")
    print("分段：" + "，".join(f"{r['status']} {r['n']}" for r in seg))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dept"); ap.add_argument("--limit", type=int, default=30); ap.add_argument("--max-minutes", type=float, default=100); ap.add_argument("--only"); ap.add_argument("--report", action="store_true"); ap.add_argument("--retry-manual", action="store_true")
    a = ap.parse_args()
    if not cf.configured(): print("缺少 Cloudflare 凭据，已跳过。"); return 0
    st = cf.Store()
    if a.report: report(st, a.dept); return 0
    if a.dept: print(f"市镇名单 {a.dept}：{communes.load_dept(st, a.dept)} 个")
    st.query("UPDATE communes SET status='pending', attempts=0 WHERE status='published' AND next_review_at IS NOT NULL AND next_review_at < ?", (now(),))  # 定期复查
    if a.retry_manual: st.query("UPDATE communes SET status='pending', attempts=0, manual_reason=NULL WHERE status='manual' AND manual_reason IN ('no_pages','error','no_text_or_rules','no_agreement')" + (" AND dept=?" if a.dept else ""), (a.dept,) if a.dept else ())
    have = {m for m, k in (("groq", "GROQ_API_KEY"), ("groq2", "GROQ_API_KEY"), ("cfai", "CLOUDFLARE_API_TOKEN"), ("cerebras", "CEREBRAS_API_KEY"), ("github", "GITHUB_MODELS_TOKEN"), ("gemini", "GEMINI_API_KEY")) if os.environ.get(k)}
    if len(have) < 2: print("可用的模型提供商不足两个（需要 GROQ_API_KEY、GITHUB_MODELS_TOKEN、GEMINI_API_KEY 中至少两个）；只做市镇名单入库，其余跳过。"); report(st, a.dept); return 0
    llm = LLM(st); llm.have = have; t0 = time.time(); done = 0; started = now(); fails = 0; last_tag = None
    q = "SELECT * FROM communes WHERE status IN ('pending','discovered','fetched') AND attempts < ?" + (" AND dept=?" if a.dept else "") + (" AND insee=?" if a.only else "") + " ORDER BY (status='fetched') DESC, (status='discovered') DESC, insee"
    params = (MAX_TRIES,) + ((a.dept,) if a.dept else ()) + ((a.only,) if a.only else ())
    for c in st.query(q, params):
        if done >= a.limit or time.time() - t0 > a.max_minutes * 60: break
        try:
            process(st, llm, c); done += 1
        except cf.R2Full as e:
            print(f"{e}，已停止（调大 R2_MAX_BYTES 或清理后再跑）。"); break
        except QuotaExhausted as e:
            print(f"免费额度用完或不足（{e}），今天到此为止。"); break
        except Exception as e:
            n = c["attempts"] + 1; msg = type(e).__name__ + ":" + str(e)[:80]
            setc(st, c["insee"], attempts=n, last_error=msg)
            if n >= MAX_TRIES: manual(st, c["insee"], "error")
            tag = str(e)[:100] if isinstance(e, RuntimeError) else ""  # RuntimeError 的消息只含"提供商 + HTTP 状态码/网络错误"，不含内容
            fr = [f for f in traceback.extract_tb(e.__traceback__) if "/pipeline/" in f.filename.replace("\\", "/")][-1]  # 只打印流水线代码里出错的文件:行号，不含内容
            print(f"  {c['insee']} 出错（第 {n} 次）：{type(e).__name__} {tag} @{os.path.basename(fr.filename)}:{fr.lineno}".rstrip())
            fails = fails + 1 if tag == last_tag else 1; last_tag = tag
            if fails >= 3: print("连续 3 个市镇同一错误，停止本次运行（多半是 API key / 模型名 / 额度问题）。"); break
    print(f"本次处理 {done} 个市镇。"); report(st, a.dept)
    if os.environ.get("GITHUB_OUTPUT"):  # 供工作流判断是否要重新部署
        n = st.query("SELECT COUNT(*) n FROM communes WHERE status='published' AND published_at >= ?", (started,))[0]["n"]
        open(os.environ["GITHUB_OUTPUT"], "a").write(f"published={n}\n")
    return 0


if __name__ == "__main__": sys.exit(main())
