# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }
from genlayer import *
import json
import hashlib

def encode(value):
    return json.dumps(value,sort_keys=True,separators=(",",":"))

def digest(value):
    return hashlib.sha256(encode(value).encode()).hexdigest()

def token(value, limit):
    return bool(value) and len(value)<=limit and all(c in "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789-._" for c in value)

def signer():
    return gl.message.sender_address.as_hex.lower()

def address(value):
    return Address(value).as_hex.lower()

@gl.contract_interface
class AnchorAPI:
    class View:
        def get_case(self,case_id: str) -> str: ...
        def get_protocol_version(self) -> str: ...
    class Write:
        pass

@gl.contract_interface
class TribunalAPI:
    class View:
        def get_decision(self,case_id: str) -> str: ...
        def get_anchor(self) -> str: ...
        def get_protocol_version(self) -> str: ...
    class Write:
        pass

class RecallActionLedger(gl.Contract):
    anchor: Address
    tribunal: Address
    records: TreeMap[str,str]

    def __init__(self,anchor_address: str,tribunal_address: str):
        self.anchor=Address(anchor_address)
        self.tribunal=Address(tribunal_address)

    def _current(self,case_id: str):
        a=AnchorAPI(self.anchor).view()
        t=TribunalAPI(self.tribunal).view()
        if a.get_protocol_version()!="recallroute-anchor-v2" or t.get_protocol_version()!="recallroute-tribunal-v2" or t.get_anchor()!=self.anchor.as_hex.lower():
            raise Exception("incompatible contract binding")
        scope=json.loads(a.get_case(case_id))
        d=json.loads(t.get_decision(case_id))
        if scope.get("case_id")!=case_id or d.get("case_id")!=case_id or d.get("anchor")!=self.anchor.as_hex.lower() or d.get("scope_hash")!=scope.get("scope_hash") or not d.get("decision_hash") or not d.get("revision"):
            raise Exception("no matching consensus decision")
        return scope,d

    def _key(self,case_id: str,revision: int):
        return case_id+":"+str(revision)

    @gl.public.view
    def get_bindings(self) -> str:
        return encode({"anchor":self.anchor.as_hex.lower(),"tribunal":self.tribunal.as_hex.lower()})

    @gl.public.view
    def get_record(self,case_id: str,revision: u32) -> str:
        return self.records.get(self._key(case_id,int(revision)),"{}")

    @gl.public.write
    def propose_hold(self,case_id: str,revision: u32,action: str) -> None:
        scope,d=self._current(case_id)
        if signer()!=scope["owner"] or d["revision"]!=int(revision) or d["status"] not in ("HOLD_MATCH","HOLD_UNKNOWN"):
            raise Exception("owner and current hold decision required")
        if action not in ("QUARANTINE","ESCALATE_TO_RECALL_OFFICER"):
            raise Exception("only protective actions allowed")
        k=self._key(case_id,int(revision))
        if k in self.records: raise Exception("already proposed")
        self.records[k]=encode({"case_id":case_id,"revision":int(revision),"decision_hash":d["decision_hash"],"action":action,"owner":scope["owner"],"reviewer":scope["reviewer"],"status":"PROPOSED"})

    @gl.public.write
    def acknowledge_hold(self,case_id: str,revision: u32) -> None:
        scope,d=self._current(case_id)
        k=self._key(case_id,int(revision))
        r=json.loads(self.records.get(k,"{}"))
        if signer()!=scope["reviewer"] or d["revision"]!=int(revision) or r.get("decision_hash")!=d["decision_hash"] or r.get("status")!="PROPOSED":
            raise Exception("reviewer and current unacknowledged hold required")
        r["status"]="ACKNOWLEDGED"
        self.records[k]=encode(r)

    @gl.public.view
    def get_current_action(self,case_id: str) -> str:
        scope,d=self._current(case_id)
        return self.records.get(self._key(case_id,d["revision"]),"{}")
