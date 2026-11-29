import unittest, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from add_paris_street import build

def rec(reg, lon, lat, n=1, **k):
    return {"regpri": reg, "regpar": "Mixte", "typsta": "Longitudinal", "arrond": 14, "placal": n, "typevoie": "RUE", "nomvoie": "TEST", "parite": "Pair", "geo_point_2d": {"lon": lon, "lat": lat}, **k}

class T(unittest.TestCase):
    def test_filters_and_fee(self):
        r = build([rec("2 ROUES", 2.3, 48.8), rec("PAYANT MIXTE", 2.3, 48.8), rec("GRATUIT", 2.31, 48.8), rec("AUTRE REGIME", 2.32, 48.8)], "d")
        self.assertEqual(sorted(str(x.get("f")) for x in r), ["None", "free", "paid"])
    def test_chain_and_split(self):
        pts = [rec("PAYANT MIXTE", 2.3 + i * 0.0003, 48.8, 2) for i in range(4)] + [rec("PAYANT MIXTE", 2.31, 48.8, 5)]
        r = build(pts, "d")
        self.assertEqual(sorted(x["k"] for x in r), [5, 8])  # 远处的点单独成段
        self.assertTrue(any("g" in x for x in r))
    def test_ids_stable(self):
        a = build([rec("PAYANT MIXTE", 2.3, 48.8)], "d"); b = build([rec("PAYANT MIXTE", 2.3, 48.8)], "d")
        self.assertEqual(a[0]["id"], b[0]["id"])
if __name__ == "__main__": unittest.main()
