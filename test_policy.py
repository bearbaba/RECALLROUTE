import unittest
from policy import Evidence as E, Finding as F, recall_disposition as r

class PolicyTests(unittest.TestCase):
    def test_recall_match(self): self.assertEqual(r([E('FDA','1','r1',F.MATCH)],'r1'),'HOLD_MATCH')
    def test_recall_exclusion(self): self.assertEqual(r([E('FDA','1','r1',F.EXCLUDED)],'r1'),'OUT_OF_SCOPE_OF_REVIEWED_NOTICE')
    def test_recall_empty(self): self.assertEqual(r([],'r1'),'HOLD_UNKNOWN')
    def test_recall_stale(self): self.assertEqual(r([E('FDA','1','r1',F.EXCLUDED)],'r2'),'HOLD_UNKNOWN')
    def test_recall_conflicting_sources_hold(self): self.assertEqual(r([E('FDA','1','r1',F.MATCH),E('FDA','2','r1',F.EXCLUDED)],'r1'),'HOLD_MATCH')
    def test_recall_missing(self): self.assertEqual(r([E('FDA','1','r1',F.EXCLUDED),E('FDA','2','r1',F.UNKNOWN)],'r1'),'HOLD_UNKNOWN')
    def test_recall_untrusted(self):
        with self.assertRaises(ValueError): r([E('FAKE','1','r1',F.EXCLUDED)],'r1')
    def test_recall_duplicate_conflict(self):
        with self.assertRaises(ValueError): r([E('FDA','1','r1',F.EXCLUDED),E('FDA','1','r1',F.MATCH)],'r1')
