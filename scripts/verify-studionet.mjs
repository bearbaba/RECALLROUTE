import {createClient} from "genlayer-js";
import {studionet} from "genlayer-js/chains";
const client=createClient({chain:studionet});
const tribunal="0x6596C963058A98F42498f7970B2f18da6B249eCb",gate="0xB607e25b3Ca549aA1eFffC1e2568C9b94A2A4558";
async function read(address,functionName,args=[]){
  return client.readContract({address,functionName,args});
}
const version=await read(tribunal,"get_protocol_version");
if(version!=="recallroute-tribunal-v1")throw Error("Unexpected tribunal protocol: "+JSON.stringify(version));
const raw=await read(gate,"get_bindings");
const binding=typeof raw==="string"?JSON.parse(raw):raw;
if(String(binding?.tribunal).toLowerCase()!==tribunal.toLowerCase())throw Error("Gate binding mismatch: "+JSON.stringify(binding));
console.log(JSON.stringify({network:"Studionet",tribunal,gate,version,binding,check:"READ_ONLY_BINDING_VERIFIED"},null,2));
