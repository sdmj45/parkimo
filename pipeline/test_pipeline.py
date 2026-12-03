import json, os, sys, tempfile, unittest
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
os.environ.pop("CLOUDFLARE_API_TOKEN", None)
import cf, crosscheck, extract, osm, parse, publish, render, run, export_layers, migrate_orders
from llm import parse_json, LLM, QuotaExhausted

A = [[2.0, 48.0 + i * 0.0005] for i in range(11)]
B = [[1.999 + i * 0.0005, 48.001] for i in range(5)]
C = [[1.999 + i * 0.0005, 48.003] for i in range(5)]
def els():
    return [{"tags": {"name": n, "highway": "residential"}, "geometry": [{"lon": p[0], "lat": p[1]} for p in l]} for n, l in (("Rue Aubert", A), ("Rue Berthe", B), ("Rue Camille", C), ("Rue Lointaine", [[2.1, 48.1], [2.1, 48.101]]))]
SEG = {"street": "Rue Aubert", "side": "both", "from": None, "to": None, "limits": None, "fee": "paid", "zone": "orange", "max_minutes": 120, "hours": [{"d": [1, 2, 3, 4, 5, 6], "f": "09:00", "t": "19:00"}], "quote": "Rue Aubert : zone orange"}
TEXT = "ARRÊTÉ n° AR24/09/0586 du 4 octobre 2024 stationnement payant zone\nArticle 2 stationnement payant zone orange\n" + "Rue Aubert : zone orange\nRue Berthe zone verte stationnement\n" * 5 + " " * 300

class Fake:
    """假 LLM：两边返回同一份（或指定的）JSON"""
    def __init__(self, g, m): self.g, self.m, self.dead = g, m, set()
    have = {"gemini", "groq"}
    def left(self, p): return 99
    def gemini(self, prompt, search=False, schema=None): return json.dumps(self.g), []
    def groq(self, prompt, tag="groq"): return json.dumps(self.m)

class T(unittest.TestCase):
    def setUp(self):
        self.d = tempfile.TemporaryDirectory(); os.environ["PIPELINE_LOCAL"] = self.d.name; self.st = cf.Store()
    def tearDown(self): self.d.cleanup()

    def test_render_three_languages(self):
        s = {"zone": "orange", "fee": "paid", "max_minutes": 120, "hours": SEG["hours"], "side": "pair", "from_street": "Rue Berthe", "to_street": "Rue Camille"}
        r = render.render_all(s)
        self.assertIn("Zone orange : payant", r["fr"]); self.assertIn("Orange zone: paid", r["en"]); self.assertIn("橙区：收费", r["zh"])
        self.assertIn("周一至周六 9:00–19:00", r["zh"]); self.assertIn("Mon–Sat 9:00–19:00", r["en"]); self.assertIn("lun–sam 9h00–19h00", r["fr"])
        self.assertIn("双号侧", r["zh"]); self.assertIn("从 Rue Berthe 到 Rue Camille", r["zh"])
        p = render.render_all({"fee": "paid", "partial": 1, "limits_fr": "côté pair, du n°8 à l'avenue X"})
        self.assertIn("详见法语原文", p["zh"]); self.assertIn("du n°8", p["fr"])

    def test_zones_need_agreement_and_real_quote(self):
        txt = "Stationnement payant zone orange : 1,20 € de l'heure, du lundi au samedi de 9h à 19h. " * 3
        z = {"zone": "zone orange", "fee": "paid", "price": "1,20 € de l'heure", "hours": "du lundi au samedi de 9h à 19h", "quote": "Stationnement payant zone orange : 1,20 € de l'heure"}
        self.assertIsNone(extract.clean_zone(dict(z, quote="x", zone="zone violette"), extract.norm_text(txt)))  # 区域名不在原文：丢弃
        self.assertIsNone(extract.clean_zone(dict(z, quote="phrase inventée"), extract.norm_text(txt))["quote"])  # 引文不在原文：不采用引文
        ok = extract.clean_zone(dict(z, price="9,99 €"), extract.norm_text(txt)); self.assertIsNone(ok["price"])  # 价格不在原文：不保留
        a = extract.clean_zone(z, extract.norm_text(txt)); b = extract.clean_zone(dict(z), extract.norm_text(txt))
        v, r = crosscheck.zcross([a], [b]); self.assertEqual((len(v), len(r)), (1, 0))
        v, r = crosscheck.zcross([a], [dict(b, price="2,40 € de l'heure")]); self.assertEqual((len(v), len(r)), (0, 1))
        c = {"name": "Testville"}; g = Fake({"zones": [z]}, {"zones": [z]})
        res = run.step_zones(g, c, [(9, txt, {"url": "u", "ref": None, "date": None})]); self.assertEqual(len(res), 1)
        run.save_zones(self.st, "99001", res, {"x": {"lines": [[[2.0, 48.0], [2.1, 48.1]]]}})
        row = self.st.query("SELECT * FROM commune_zones WHERE insee='99001'")[0]; self.assertEqual((row["zone"], row["max_lat"]), ("zone orange", 48.1))

    def test_crosscheck_needs_agreement(self):
        ver, rev = crosscheck.cross([SEG], [dict(SEG, quote=None)]); self.assertEqual((len(ver), len(rev)), (1, 0))
        ver, rev = crosscheck.cross([SEG], [dict(SEG, max_minutes=60)]); self.assertEqual(len(ver), 0); self.assertTrue(rev)
        ver, rev = crosscheck.cross([SEG], []); self.assertEqual(len(ver), 0); self.assertEqual(len(rev), 1)
        ver, rev = crosscheck.cross([SEG], [dict(SEG, fee="free")]); self.assertEqual(len(ver), 0)

    def test_clean_rejects_invented_street(self):
        tn = "article 2 rue aubert zone orange"
        self.assertIsNone(extract.clean(dict(SEG, street="Rue Fantôme"), tn))
        self.assertIsNone(extract.clean(dict(SEG, fee="maybe"), tn))
        c = extract.clean(dict(SEG, quote="texte inventé"), tn); self.assertIsNone(c["quote"])

    def test_osm_locate(self):
        ways = osm.to_lines(els())
        g, s, p = osm.locate(ways, {"street": "Rue Aubert", "from_street": "Rue Berthe", "to_street": "Rue Camille"})
        self.assertEqual((s, p, g[0][0], g[0][-1]), ("part", 0, [2.0, 48.001], [2.0, 48.003]))
        self.assertEqual(osm.locate(ways, {"street": "Rue Aubert", "limits_fr": "côté pair"})[1:], ("full", 1))
        self.assertEqual(osm.locate(ways, {"street": "Rue Inconnue"})[1:], ("none", 0))

    def test_parse(self):
        ref, date = parse.ref_and_date(TEXT); self.assertEqual(date, "2024-10-04"); self.assertIn("24", ref)
        self.assertTrue(parse.chunks(TEXT)); self.assertEqual(parse.chunks("bonjour"), [])
        self.assertEqual(parse_json('```json\n{"a":1}\n```'), {"a": 1})

    def test_publish_review_when_osm_misses(self):
        ways = osm.to_lines(els())
        seg = {"street": "Rue Introuvable", "fee": "paid", "hours": []}
        self.assertEqual(publish.add_segment(self.st, "99001", seg, ways, {})["status"], "review")
        self.assertEqual(publish.add_segment(self.st, "99001", dict(seg, street="Rue Aubert"), ways, {})["status"], "verified")

    def test_end_to_end_both_models_agree(self):
        osm.fetch_ways = lambda insee: els()
        self.st.query("INSERT INTO communes (insee,name,dept,status) VALUES ('99001','Testville','99','fetched')")
        self.st.put("communes/99001/x.html", ("<html><body><p>Testville stationnement</p><pre>" + TEXT + "</pre></body></html>").encode())
        self.st.query("INSERT INTO documents (insee,url,kind,r2_key,sha256,status) VALUES ('99001','https://x/a','html','communes/99001/x.html','s','ok')")
        good = {"exhaustive": None, "segments": [SEG, dict(SEG, street="Rue Berthe", zone="verte", quote="Rue Berthe zone verte")]}
        c = self.st.query("SELECT * FROM communes")[0]
        run.step_extract(self.st, Fake(good, good), c)
        rows = self.st.query("SELECT status, street FROM segments ORDER BY street")
        self.assertEqual([r["status"] for r in rows], ["verified", "verified"])
        self.assertEqual(self.st.query("SELECT status FROM communes")[0]["status"], "published")
        # 两个模型意见不一 → 不发布
        bad = {"exhaustive": None, "segments": [dict(SEG, max_minutes=30)]}
        self.st.query("UPDATE communes SET status='fetched'")
        run.step_extract(self.st, Fake(good, bad), self.st.query("SELECT * FROM communes")[0])
        self.assertEqual(self.st.query("SELECT COUNT(*) n FROM segments WHERE status='verified'")[0]["n"], 0)
        self.assertEqual(self.st.query("SELECT status, manual_reason FROM communes")[0]["manual_reason"], "no_agreement")

    def test_export_features(self):
        ways = osm.to_lines(els())
        publish.add_segment(self.st, "99001", {"street": "Rue Aubert", "from_street": "Rue Berthe", "to_street": "Rue Camille", "fee": "paid", "zone": "orange", "hours": [], "quote_fr": "q"}, ways, {"url": "https://www.ville.fr/a.pdf", "ref": "R1", "date": "2024-01-01"})
        publish.add_segment(self.st, "99001", {"street": "Rue Aubert", "limits_fr": "côté pair", "fee": "paid", "hours": []}, ways, {})
        fs = export_layers.features(self.st.query("SELECT * FROM segments WHERE status='verified'"))
        self.assertEqual(len(fs), 2)
        self.assertNotIn("pt", fs[0]); self.assertEqual(fs[1]["pt"], 1)
        self.assertEqual((fs[0]["f"], fs[0]["sn"], fs[0]["q"]), ("paid", "www.ville.fr", "q")); self.assertIn("橙区", fs[0]["tz"])

    def test_admin_overrides(self):
        from overrides import apply_overrides
        ways = osm.to_lines(els())
        publish.add_segment(self.st, "99001", {"street": "Rue Aubert", "fee": "paid", "hours": []}, ways, {})
        publish.add_segment(self.st, "99001", {"street": "Rue Berthe", "fee": "paid", "hours": []}, ways, {})
        rows = self.st.query("SELECT * FROM segments")
        ov = lambda **k: dict({"insee": "99001", "street": "Rue Aubert", "side": "both", "from_street": ""}, **k)
        out = apply_overrides(rows, [ov(fee="free", status="review")])
        a = next(r for r in out if r["street"] == "Rue Aubert")
        self.assertEqual((a["fee"], a["status"], a["agreement"]), ("free", "review", "admin"))
        self.assertEqual(next(r for r in out if r["street"] == "Rue Berthe")["fee"], "paid")  # 其他行不受影响
        self.assertEqual([r["street"] for r in apply_overrides(rows, [ov(parking="no")])], ["Rue Berthe"])  # 没有停车位 → 剔除
        self.assertEqual(apply_overrides(rows, [ov(fee=None)])[0]["fee"], "paid")  # NULL 不覆盖
        self.assertEqual(len(apply_overrides(rows, [])), 2)  # 撤销（无覆盖行）→ 恢复原样

    def test_feature_overrides(self):
        from overrides import apply_feature_overrides
        cells = {"1_1": [{"id": "st-way-1", "f": "free"}, {"id": "pst-a", "f": "paid"}, {"id": "st-way-2"}, {"id": "st-way-3", "f": "paid"}, {"id": "pl-9-0", "i": 1, "g": [[0, 0], [1, 1]]}]}
        ovs = [{"fid": "st-way-1", "fee": "paid", "status": "verified"}, {"fid": "pst-a", "fee": None, "status": "review"},
               {"fid": "st-way-2", "fee": "free", "status": "verified"}, {"fid": "nope", "fee": "free", "status": "verified"}]
        ovs.append({"fid": "pl-9-0", "fee": "free", "status": "verified"})
        self.assertEqual(apply_feature_overrides(cells, ovs), 4)
        c = {f["id"]: f for f in cells["1_1"]}
        self.assertEqual((c["st-way-1"]["f"], c["st-way-1"]["ov"]), ("paid", 1))      # 免费 → 收费
        self.assertNotIn("f", c["pst-a"]); self.assertEqual(c["pst-a"]["ov"], 1)      # 改回待核实
        self.assertEqual(c["st-way-2"]["f"], "free")                                   # 待核实 → 免费
        self.assertNotIn("ov", c["st-way-3"])                                          # 无覆盖不动
        self.assertEqual(c["pl-9-0"]["f"], "free"); self.assertNotIn("i", c["pl-9-0"])  # 推断层要素确认后不再是推断（否则前台仍画灰色推断线）

    def test_export_places(self):
        import export_places
        ps = [{"id": "a", "fee": "paid", "confidence": "low"}, {"id": "b", "fee": "paid", "confidence": "high"}, {"id": "c", "fee": "paid", "confidence": "high"}]
        ov = [{"place_id": "a", "field": "fee", "value": "free", "source": "auto"}, {"place_id": "b", "field": "fee", "value": "free", "source": "auto"},
              {"place_id": "c", "field": "fee", "value": "free", "source": "admin:x"}, {"place_id": "a", "field": "spaces", "value": "12", "source": "auto"}, {"place_id": "a", "field": "fee", "value": "bad", "source": "admin:x"}, {"place_id": "zz", "field": "fee", "value": "free", "source": "auto"}]
        n = export_places.apply(ps, ov, "2026-12-02")
        self.assertEqual((ps[0]["fee"], ps[0]["spaces"], ps[1]["fee"], ps[2]["fee"], n), ("free", 12, "paid", "free", 3))  # 高可信不吃自动结果，但吃管理员；非法值忽略

    def test_r2_cap(self):
        cf.R2_MAX_BYTES = 10
        self.st.put("a", b"12345"); self.st.put("a", b"123456")  # 同 key 覆盖按新大小算
        with self.assertRaises(cf.R2Full): self.st.put("b", b"123456")
        cf.R2_MAX_BYTES = 8 * 1024 ** 3

    def test_pick_flash(self):
        from llm import pick_flash
        ns = ["models/gemini-2.5-flash", "models/gemini-3-flash", "models/gemini-3-flash-lite", "models/gemini-3-flash-preview", "models/gemini-2.5-pro", "models/gemini-3-flash-image"]
        self.assertEqual(pick_flash(ns), "gemini-3-flash")
        self.assertEqual(pick_flash(["models/gemini-4-flash-preview-x", "models/gemini-4-flash-lite"]), "gemini-4-flash-preview-x")
        self.assertIsNone(pick_flash(["models/gemini-3-pro"]))

    def test_rank_gemma(self):
        from llm import rank_gemma
        self.assertEqual(rank_gemma(["models/gemma-3-27b-it", "models/gemma-4-26b-a4b-it", "models/gemma-4-31b-it", "models/gemini-3-flash"]), ["gemma-4-31b-it", "gemma-4-26b-a4b-it", "gemma-3-27b-it"])

    def test_rank_groq(self):
        from llm import rank_groq
        r = rank_groq(["whisper-large-v3", "llama-3.1-8b-instant", "llama-3.3-70b-versatile", "openai/gpt-oss-120b", "meta-llama/llama-guard-4-12b", "openai/gpt-oss-20b"])
        self.assertEqual(r[:3], ["llama-3.3-70b-versatile", "openai/gpt-oss-120b", "openai/gpt-oss-20b"]); self.assertNotIn("whisper-large-v3", r)

    def test_quota(self):
        import llm; llm.LIMITS["gemini"] = 1
        l = LLM(self.st); l._count("gemini")
        with self.assertRaises(QuotaExhausted): l._count("gemini")

def test_discover_site():
    import discover, fetch
    html = "<a href='/vie/stationnement-payant'>Stationnement</a><a href='/a.pdf'>Arrêté parking</a><a href='https://x.com/stationnement'>x</a><a href='/contact'>c</a>".encode()
    old = (fetch.get, discover.official_site)
    fetch.get = lambda u: (200, "text/html", html); discover.official_site = lambda c: "https://www.ville.fr/"
    try: pages, home = discover.discover_site({"insee": "1"})
    finally: fetch.get, discover.official_site = old
    assert [p["url"] for p in pages] == ["https://www.ville.fr/vie/stationnement-payant", "https://www.ville.fr/a.pdf"]


def test_pick_models():
    import run
    class L:
        have = {"groq", "github", "gemini"}
        def __init__(s, left): s.l = left
        def left(s, m): return s.l.get(m, 0)
    assert run.pick_models(L({"groq": 9, "github": 9, "gemini": 9}), 3) == ("groq", "github")
    assert run.pick_models(L({"groq": 9, "github": 1, "gemini": 9}), 3) == ("groq", "gemini")
    try: run.pick_models(L({"groq": 9}), 3); assert False
    except run.QuotaExhausted: pass


if __name__ == "__main__": unittest.main()


def test_raa_links():
    import fetch
    html = "<a href='/raa/2025-03.pdf'>RAA mars 2025</a><a href='/raa/arrete-stationnement-rue-x.pdf'>Arrêté portant réglementation du stationnement rue X</a><a href='/raa?page=2'>Page suivante</a><a href='https://autre.fr/stationnement.pdf'>x</a>".encode()
    docs, subs = fetch.raa_links(html, "https://www.ville.fr/raa")
    assert docs == ["https://www.ville.fr/raa/arrete-stationnement-rue-x.pdf"] and subs == ["https://www.ville.fr/raa?page=2"]
