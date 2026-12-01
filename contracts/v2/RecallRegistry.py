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

class RecallRegistry(gl.Contract):
    cases: TreeMap[str,str]

    def __init__(self):
        pass

    @gl.public.write
    def open_case(self,case_id: str,recall_number: str, product: str, lot: str,reviewer: str) -> None:
        if not recall_number.startswith("F-") or not token(recall_number,32) or not product.strip() or len(product)>200 or not lot.strip() or len(lot)>100:
            raise Exception("invalid inventory identity")
        if len(case_id)!=32 or any(c not in "0123456789abcdef" for c in case_id) or case_id in self.cases:
            raise Exception("invalid or duplicate case ID")
        owner=signer()
        reviewer_address=address(reviewer)
        if reviewer_address==owner or reviewer_address=="0x"+"0"*40:
            raise Exception("independent nonzero reviewer required")
        scope={"case_id":case_id,"owner":owner,"reviewer":reviewer_address,"recall_number":recall_number.strip(),"product":product.strip(),"lot":lot.strip()}
        scope["scope_hash"]=digest(scope)
        self.cases[case_id]=encode(scope)

    @gl.public.view
    def get_case(self,case_id: str) -> str:
        return self.cases.get(case_id,"{}")

    @gl.public.view
    def get_protocol_version(self) -> str:
        return "recallroute-anchor-v1"
