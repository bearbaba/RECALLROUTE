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
        instance.decisions = {}
        instance.records = {}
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
class Address(str):
    @property
    def as_hex(self): return str(self)
fake.Address=Address
instances={}
def interface(cls):
    class Proxy:
        def __init__(self,addr): self.addr=str(addr)
        def view(self): return instances[self.addr]
    return Proxy
fake.gl.contract_interface=interface

fake.u32=int
fake.TreeMap=dict
sys.modules["genlayer"]=fake
def load(name):
    spec=importlib.util.spec_from_file_location(name,"contracts/v2/"+name+".py")
    module=importlib.util.module_from_spec(spec)
    sys.modules[name]=module
    spec.loader.exec_module(module)
    return getattr(module,name)

Registry=load("RecallRegistry")
Tribunal=load("ScopeTribunal")
Gate=load("RecallActionLedger")
OWNER=Address("0x"+"a"*40)
REVIEWER=Address("0x"+"b"*40)
OTHER=Address("0x"+"c"*40)
ANCHOR="0x"+"1"*40
TRIBUNAL="0x"+"2"*40
ID="1"*32

fixture={"results":[{"recall_number":"F-001-2026","product_description":"Example cereal","code_info":"Affected lot L123; lot L123 only","status":"Ongoing"}]}
vendor_page=""
answer={"stance":"MATCH","quote":"Affected lot L123"}
allowed_quotes={"Affected lot L123","lot L123 only"}


class CrossContractTests(unittest.TestCase):
    def setUp(self):
        instances.clear()
        fake.gl.vm.tamper=None
        fake.gl.message.sender_address=OWNER
        self.anchor=Registry()
        self.tribunal=Tribunal(ANCHOR)
        self.gate=Gate(ANCHOR,TRIBUNAL)
        instances[ANCHOR]=self.anchor
        instances[TRIBUNAL]=self.tribunal
        self.args=("F-001-2026","Example cereal","L123")
        self.anchor.open_case(ID,*self.args,REVIEWER)
    def assess(self):
        self.tribunal.assess(ID,0)
    def test_explicit_constructor(self):
        self.assertIn('__init__', Registry.__dict__)
    def test_duplicate_and_same_reviewer(self):
        with self.assertRaises(Exception): self.anchor.open_case(ID,*self.args,REVIEWER)
        with self.assertRaises(Exception): self.anchor.open_case("2"*32,*self.args,OWNER)
    def test_unknown_case(self):
        with self.assertRaises(Exception): self.tribunal.assess("3"*32,0)
    def test_owner_required(self):
        fake.gl.message.sender_address=OTHER
        with self.assertRaises(Exception): self.tribunal.assess(ID,0)
    def test_scope_bound_history(self):
        self.assess()
        one=json.loads(self.tribunal.get_revision(ID,1))
        scope=json.loads(self.anchor.get_case(ID))
        self.assertEqual(one["scope_hash"],scope["scope_hash"])
        self.tribunal.assess(ID,1)
        self.assertEqual(one,json.loads(self.tribunal.get_revision(ID,1)))
        with self.assertRaises(Exception): self.tribunal.assess(ID,1)
    def test_forged_consensus_rejected(self):
        fake.gl.vm.tamper=lambda x:{**x,"quote":"forged evidence"}
        with self.assertRaises(RuntimeError): self.assess()
        self.assertEqual(self.tribunal.get_decision(ID),"{}")
    def test_requires_decision(self):
        with self.assertRaises(Exception): self.gate.propose_hold(ID,1,"QUARANTINE")
    def test_dual_ack_and_stale(self):
        self.assess()
        with self.assertRaises(Exception): self.gate.propose_hold(ID,1,"RELEASE")
        self.gate.propose_hold(ID,1,"QUARANTINE")
        with self.assertRaises(Exception): self.gate.acknowledge_hold(ID,1)
        fake.gl.message.sender_address=REVIEWER
        self.gate.acknowledge_hold(ID,1)
        with self.assertRaises(Exception): self.gate.acknowledge_hold(ID,1)
        self.assertEqual(json.loads(self.gate.get_record(ID,1))["status"],"ACKNOWLEDGED")
        fake.gl.message.sender_address=OWNER
        self.tribunal.assess(ID,1)
        self.assertEqual(self.gate.get_current_action(ID),"{}")
        with self.assertRaises(Exception): self.gate.propose_hold(ID,1,"QUARANTINE")
