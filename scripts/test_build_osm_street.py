import unittest, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from build_osm_street import feature, simplify, add_street_names
import json, tempfile, os

def way(i, tags, coords=((2.344, 48.816), (2.346, 48.817))):
    return {"id": i, "properties": tags, "geometry": {"type": "LineString", "coordinates": [list(c) for c in coords]}}

class T(unittest.TestCase):
    def test_street_name_from_nearest_road(self):
        feats = [{"id": "a", "x": 2.3405, "y": 48.8140, "p": "street_side"}, {"id": "b", "x": 2.3405, "y": 48.8150, "p": "street_side"}, {"id": "c", "x": 2.3405, "y": 48.8140, "a": "Keep", "p": "x"}]
        road = lambda name, hw, y: {"type": "Feature", "properties": {"name": name, "highway": hw}, "geometry": {"type": "LineString", "coordinates": [[2.3400, y], [2.3410, y]]}}
        with tempfile.NamedTemporaryFile("w", suffix=".seq", delete=False, encoding="utf-8") as fh:
            for r in (road("Rue Près", "residential", 48.81405), road("Chemin Piéton", "footway", 48.81401), road("Rue Loin", "residential", 48.8143)): fh.write("\x1e" + json.dumps(r) + "\n")
        n, _ = add_street_names(feats, fh.name); os.unlink(fh.name)
        self.assertEqual((n, feats[0]["a"], "a" in feats[1], feats[2]["a"]), (1, "Rue Près", False, "Keep"))

    def test_closed_linestring_lane_gets_outline(self):
        ring = [[2.3480, 48.8164], [2.3484, 48.8164], [2.3484, 48.8165], [2.3480, 48.8165], [2.3480, 48.8164]]
        f = feature({"id": "w10", "properties": {"amenity": "parking", "parking": "lane"}, "geometry": {"type": "LineString", "coordinates": ring}})
        self.assertEqual(len(f["pg"]), 4)
    def test_lane_polygon_keeps_outline(self):
        ring = [[2.3480, 48.8164], [2.3484, 48.8164], [2.3484, 48.8165], [2.3480, 48.8165], [2.3480, 48.8164]]
        f = feature({"id": "w9", "properties": {"amenity": "parking", "parking": "lane"}, "geometry": {"type": "Polygon", "coordinates": [ring]}})
        self.assertEqual(f["p"], "lane")
        self.assertEqual(len(f["pg"]), 4)
        self.assertNotIn("g", f)
    def test_segment_both_sides_ticket(self):
        f = feature(way("w1", {"name": "Rue A", "parking:both": "parallel", "parking:condition:both": "ticket"}))
        self.assertEqual((f["id"], f["a"], f["s"], f["f"]), ("st-way-1", "Rue A", "both", "paid"))
    def test_no_parking_sides_skipped(self):
        self.assertIsNone(feature(way("w2", {"parking:left": "no", "parking:right": "separate"})))
    def test_unknown_fee_left_empty(self):
        self.assertNotIn("f", feature(way("w3", {"parking:left": "lane"})))
    def test_street_side_point_and_capacity(self):
        f = feature({"id": "n4", "properties": {"amenity": "parking", "parking": "street_side", "capacity": "4"}, "geometry": {"type": "Point", "coordinates": [2.3445, 48.8162]}})
        self.assertEqual((f["p"], f["k"]), ("street_side", 4))
    def test_surface_lot_not_in_street_layer(self):
        self.assertIsNone(feature({"id": "n5", "properties": {"amenity": "parking"}, "geometry": {"type": "Point", "coordinates": [2.3, 48.8]}}))
    def test_outside_idf_skipped(self):
        self.assertIsNone(feature(way("w6", {"parking:both": "lane"}, ((4.8, 45.7), (4.81, 45.71)))))
    def test_segment_keeps_shape_and_length(self):
        f = feature(way("w7", {"parking:both": "lane"}, ((2.3440, 48.8160), (2.3445, 48.8160), (2.3450, 48.8160), (2.3450, 48.8165))))
        self.assertEqual(f["g"], [[2.344, 48.816], [2.345, 48.816], [2.345, 48.8165]])  # 共线中间点被简化
        self.assertGreater(f["l"], 50)
    def test_point_parking_has_no_line(self):
        f = feature({"id": "n8", "properties": {"amenity": "parking", "parking": "lane"}, "geometry": {"type": "Point", "coordinates": [2.3445, 48.8162]}})
        self.assertNotIn("g", f)
    def test_simplify_short(self):
        self.assertEqual(simplify([[0, 0], [1, 1]]), [[0, 0], [1, 1]])
if __name__ == "__main__": unittest.main()
