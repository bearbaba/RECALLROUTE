"""Execute real contract Python logic with a fake GenLayer runtime. NOT GenVM."""
import importlib.util
import sys
import types
import unittest
import json
from dataclasses import dataclass
from copy import deepcopy

class Return:
    def __init__(self, calldata): self.calldata = calldata

class VM:
    Return = Return
    tamper = None
    def run_nondet_unsafe(self, leader, validator):
        outcome = leader()
        if self.tamper: outcome = self.tamper(outcome)
        if not validator(Return(outcome)): raise RuntimeError("validator rejected")
        return outcome

class Contract:
    def __new__(cls, *a, **k):
        instance = super().__new__(cls)
        instance.cases = {}
        instance.history = {}
        return instance

identity = lambda x: x
def web_get(url):
    return types.SimpleNamespace(body=json.dumps(fixture).encode())
def render(url,mode): return vendor_page
def prompt(p, response_format):
    if "candidate_quote" in p and '"candidate_quote": null' not in p:
        # Verify a supplied excerpt independently in this controlled fixture.
        q = json.loads(p.split("DATA: ",1)[1].split("\nIndependently",1)[0]).get("candidate_quote")
        return {"stance":answer["stance"],"quote":q if q in allowed_quotes else ""}
    return deepcopy(answer)

fake = types.ModuleType("genlayer")
fake.gl = types.SimpleNamespace(Contract=Contract,public=types.SimpleNamespace(write=identity,view=identity),message=types.SimpleNamespace(sender_address="alice"),storage=types.SimpleNamespace(copy_to_memory=deepcopy),nondet=types.SimpleNamespace(web=types.SimpleNamespace(get=web_get,render=render),exec_prompt=prompt),vm=VM())
fake.allow_storage=identity
fake.Address=str
fake.u32=int
fake.TreeMap=dict
sys.modules["genlayer"]=fake
spec=importlib.util.spec_from_file_location("candidate","prototypes/RecallRoute.py")
mod=importlib.util.module_from_spec(spec)
sys.modules["candidate"]=mod
spec.loader.exec_module(mod)

fixture={"results":[{"recall_number":"F-001-2026","product_description":"Example cereal","code_info":"Affected lot L123; lot L123 only","status":"Ongoing"}]}
vendor_page=""
answer={"stance":"MATCH","quote":"Affected lot L123"}
allowed_quotes={"Affected lot L123","lot L123 only"}

class ContractTests(unittest.TestCase):
    def setUp(self):
        fake.gl.vm.tamper=None
        fake.gl.message.sender_address="alice"
        self.c=mod.RecallRoute()
        self.id="a"*32
        self.c.open_case(self.id,"F-001-2026","Example cereal","L123")
    def test_live_logic_mock(self):
        self.c.assess(self.id,0)
        self.assertEqual(self.c.cases[self.id].status,"HOLD_MATCH")
        original=self.c.get_revision(self.id,1)
        self.c.assess(self.id,1)
        self.assertEqual(self.c.get_revision(self.id,1),original)
    def test_alternate_quote(self):
        fake.gl.vm.tamper=lambda x:{**x,"quote":"lot L123 only"}
        self.c.assess(self.id,0)
        self.assertEqual(self.c.cases[self.id].status,"HOLD_MATCH")
    def test_forged_quote(self):
        fake.gl.vm.tamper=lambda x:{**x,"quote":"fake lot"}
        with self.assertRaises(RuntimeError): self.c.assess(self.id,0)
        self.assertEqual(self.c.cases[self.id].revision,0)
    def test_wrong_owner(self):
        fake.gl.message.sender_address="bob"
        with self.assertRaises(Exception): self.c.assess(self.id,0)
    def test_stale_revision(self):
        with self.assertRaises(Exception): self.c.assess(self.id,1)
    def test_duplicate_case(self):
        with self.assertRaises(Exception): self.c.open_case(self.id,"F-001-2026","Example cereal","L123")
