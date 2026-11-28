import unittest, datetime as dt, sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parent))
from apply_correction import apply

def place(): return {"id": "p1", "hours": "24h / 24", "fee": "paid", "sources": ["https://a.example"], "checked": "2020-01-01"}

class T(unittest.TestCase):
    def test_apply_patch(self):
        ps = [place()]; ok, note = apply(ps, {"place_id": "p1", "patch": {"hours": "07h / 23h", "add_source": "https://b.example"}}, "2026-11-28")
        self.assertTrue(ok); self.assertEqual(ps[0]["hours"], "07h / 23h"); self.assertEqual(ps[0]["checked"], "2026-11-28"); self.assertIn("https://b.example", ps[0]["sources"])
    def test_non_whitelisted_ignored(self):
        ps = [place()]; ok, _ = apply(ps, {"place_id": "p1", "patch": {"lat": 1, "id": "x", "sources": []}}, "2026-11-28")
        self.assertFalse(ok); self.assertEqual(ps[0], place())
    def test_bad_fee_and_http_source(self):
        ps = [place()]; ok, _ = apply(ps, {"place_id": "p1", "patch": {"fee": "gratis", "add_source": "http://insecure"}}, "2026-11-28")
        self.assertFalse(ok)
    def test_unknown_place(self):
        ok, note = apply([place()], {"place_id": "zz", "patch": {"hours": "x"}}, "2026-11-28"); self.assertFalse(ok); self.assertIn("找不到", note)

if __name__ == "__main__": unittest.main()
