import unittest, sys, os
sys.path.insert(0, os.path.dirname(__file__))
from dedupe_places import dedupe, name_similar, merge

def P(id, name, lat, lon, **kw):
    return {"id": id, "name": name, "type": "garage", "lat": lat, "lon": lon, "sources": [f"s/{id}"], **kw}

class T(unittest.TestCase):
    def test_same_name_close(self):
        r, n = dedupe([P("osm-w1", "Parking Gare de Lyon", 48.8443, 2.3744), P("opendata-1", "Parking Gare de Lyon", 48.84435, 2.37445)])
        self.assertEqual((len(r), n), (1, 1))
        self.assertEqual(r[0]["id"], "opendata-1")  # 保留非 OSM
        self.assertEqual(len(r[0]["sources"]), 2)

    def test_very_close_different_name(self):
        r, _ = dedupe([P("a", "Foo", 48.0, 2.0), P("osm-b", "Bar", 48.00005, 2.0)])
        self.assertEqual(len(r), 1)

    def test_mid_distance_needs_name(self):
        a, b = P("a", "Parking Hugo", 48.0, 2.0), P("osm-b", "Centre Commercial Nord", 48.0004, 2.0)  # ~44 m
        self.assertEqual(len(dedupe([a, b])[0]), 2)
        b["name"] = "Parking"  # 泛称 → 合并
        self.assertEqual(len(dedupe([a, b])[0]), 1)
        b["name"] = "Hugo"
        self.assertEqual(len(dedupe([a, b])[0]), 1)

    def test_far_not_merged(self):
        self.assertEqual(len(dedupe([P("a", "X", 48.0, 2.0), P("osm-b", "X", 48.001, 2.0)])[0]), 2)

    def test_type_mismatch(self):
        a, b = P("a", "X", 48, 2), P("b", "X", 48, 2, type="street")
        self.assertEqual(len(dedupe([a, b])[0]), 2)

    def test_fill_missing_fields(self):
        o = P("osm-1", "Parking", 48, 2, spaces=120, fee="paid", operator="Indigo")
        a = P("a", "Parking Nation", 48, 2, fee="unknown")
        r = dedupe([o, a])[0][0]
        self.assertEqual((r["id"], r["name"], r["spaces"], r["fee"], r["operator"]), ("a", "Parking Nation", 120, "paid", "Indigo"))

    def test_osm_internal_and_chain(self):
        r, n = dedupe([P("osm-1", "P", 48, 2), P("osm-2", "P", 48.00003, 2), P("osm-3", "Q", 49, 3)])
        self.assertEqual((len(r), n), (2, 1))

    def test_no_mutation(self):
        a, b = P("a", "X", 48, 2), P("osm-b", "X", 48, 2, spaces=5)
        merge(a, b); self.assertNotIn("spaces", a)

    def test_name_similar(self):
        self.assertTrue(name_similar("Parking Saint-Lazare", "Saint Lazare"))
        self.assertFalse(name_similar("Parking Hugo", "Parking Nation"))
        self.assertFalse(name_similar("P+R Haute Vue", "P+R Gare (La Ferte-Sous-Jouarre)"))

if __name__ == "__main__": unittest.main()
