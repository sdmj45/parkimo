import unittest, sys, os, json, tempfile
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
import build_zone_streets as z

SQ = [(2.3400, 48.8100), (2.3410, 48.8100), (2.3410, 48.8110), (2.3400, 48.8110)]  # 约 75 m × 111 m 的"收费区"

class T(unittest.TestCase):
    def test_zones_near(self):
        zs = z.Zones([SQ])
        self.assertTrue(zs.near(2.3405, 48.8105))   # 面内
        self.assertTrue(zs.near(2.3411, 48.8105))   # 面外 ~7 m：在缓冲内
        self.assertFalse(zs.near(2.3420, 48.8105))  # 面外 ~73 m
    def test_infer_only_outside_and_inside_commune(self):
        # 南北向道路穿过收费区并向北延伸出区；市镇边界覆盖整个范围
        c = [[2.3405, 48.8090 + i * 0.0002] for i in range(0, 61)]  # 48.8090 → 48.8210
        with tempfile.TemporaryDirectory() as d:
            json.dump({"geometry": {"type": "Polygon", "coordinates": [[[2.339, 48.808], [2.342, 48.808], [2.342, 48.8205], [2.339, 48.8205], [2.339, 48.808]]]}}, open(f"{d}/contour_99999.json", "w"))
            rp = f"{d}/roads.seq"
            with open(rp, "w") as fh:
                for hw in ("residential", "footway", "primary"): fh.write(json.dumps({"properties": {"name": "Rue " + hw, "highway": hw}, "geometry": {"type": "LineString", "coordinates": c}}) + "\n")
            z.CACHE = d
            out = z.infer("saemes", "X", "99999", [SQ], rp)
        self.assertTrue(out)
        self.assertTrue(all(f["a"] == "Rue residential" and f["i"] == 1 and "f" not in f for f in out))  # 只有居住类道路，且不带收费状态
        self.assertTrue(all(not (48.8098 < p[1] < 48.8112) for f in out for p in f["g"]))  # 收费区（含缓冲）内不推断
    def test_saemes_text(self):
        t = z.saemes_text({"jours_et_horaires_payants": "Du lundi au samedi de 9h à 19h", "duree_de_stationnement_maximale": "0001-01-01T02:00:00+00:00", "gratuite": "30 premières minutes gratuites", "horaire_vl_1h00_1_hr": 1.0, "horaire_vl_2h00_2_hr": "3.00 €"})
        self.assertIn("max 2 h", t); self.assertIn("1 h 1,00 €", t); self.assertIn("2 h 3,00 €", t)

class Orders(unittest.TestCase):
    def test_names(self):
        self.assertEqual(z.key("Avenue du Onze Novembre"), z.key("Avenue du 11 Novembre"))
        self.assertEqual(z.key("Rue Jean-Charles Persil"), z.key("rue jean charles persil"))
        self.assertEqual(z.core("Rue d'Alembert"), z.core("Avenue d'Alembert"))  # 类型词不同：核心相同
        self.assertNotEqual(z.key("Rue d'Alembert"), z.key("Avenue d'Alembert"))
    def test_private(self):
        self.assertTrue(z.private({"name": "Résidence Antony-Châtenay"}))
        self.assertTrue(z.private({"name": "Rue X", "access": "private"}))
        self.assertFalse(z.private({"name": "Rue de la Station"}))
    def test_order_text(self):
        full = {"street": "Rue A", "zone": "verte", "days": "lun–sam (sauf fériés)"}
        self.assertEqual(z.order_text([full], "9h")[0], "paid")
        self.assertEqual(z.order_text([{"street": "Rue A", "zone": "blanche", "days": "lun"}], "9h")[0], "free")
        self.assertIsNone(z.order_text([{**full, "limits": "de B à C"}], "9h")[0])      # 只管部分路段：不上色，待核实
        self.assertIsNone(z.order_text([full, {**full, "zone": "orange"}], "9h")[0])   # 多个区：待核实
        self.assertIsNone(z.order_text([{"street": "Rue A", "zone": "rouge"}], "9h")[0])
    def test_antony_order_file(self):
        od = json.load(open(os.path.join(z.ORDERS_DIR, "antony_AR24090586.json"), encoding="utf-8"))
        self.assertEqual(od["ref"], "AR24/09/0586")
        self.assertIn("Rue Jean Jaurès", [e["street"] for e in od["entries"]])
        self.assertTrue(all(e["zone"] in z.ZONE_RULE for e in od["entries"]))

if __name__ == "__main__": unittest.main()
