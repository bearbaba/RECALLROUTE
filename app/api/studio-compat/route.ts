import {NextResponse} from "next/server";
export const dynamic="force-dynamic";
const rpc="https://studio.genlayer.com/api";
async function call(method:string,params:unknown[]=[]){
 try{const r=await fetch(rpc,{method:"POST",headers:{"content-type":"application/json"},body:JSON.stringify({jsonrpc:"2.0",id:1,method,params}),cache:"no-store",signal:AbortSignal.timeout(8000)});if(!r.ok)return null;const j=await r.json();return j.error?null:j.result??null;}catch{return null;}
}
export async function GET(){
 const [chainId,fees]=await Promise.all([call("eth_chainId"),call("sim_getFeeConfig")]);
 return NextResponse.json({chainId,studioLine:fees===null?"unknown":"v0.6"},{headers:{"Cache-Control":"no-store"}});
}
