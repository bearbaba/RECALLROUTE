"use client";
import {useEffect,useRef,useState} from "react";
import {connectWallet,getInjectedProvider,getWalletSession,publicRead,submitWrite,type WalletSession} from "../lib/genlayer";
import type {ChainSnapshot} from "../lib/tx-status";
import {config} from "../lib/config";
const ADDRESS=process.env.NEXT_PUBLIC_CONTRACT_ADDRESS||"";
const configured=/^0x[0-9a-fA-F]{40}$/.test(ADDRESS)&&!/^0x0{40}$/.test(ADDRESS);
type RecordData={owner:string;revision:number;status:string;evidence:string;[key:string]:unknown};
type Pending={hash:string;id:string;method:"open_case"|"assess";revision:number;signer:string;values:string[]};
const storageKey=config.name+":pending:"+ADDRESS;
function parseRecord(raw:string):RecordData{
 const x=JSON.parse(raw);
 if(!x||typeof x.owner!=="string"||!Number.isInteger(x.revision)||typeof x.status!=="string")throw Error("No matching case found on chain.");
 return x;
}
function matches(r:RecordData,values:string[]){return config.fields.every((f,i)=>r[f.key]===values[i]);}
function validId(s:string){return /^[a-f0-9]{32}$/.test(s);}
export default function Page(){
 const [wallet,setWallet]=useState<WalletSession|null>(null),[values,setValues]=useState<string[]>(config.fields.map(()=>"")),[id,setId]=useState(""),[record,setRecord]=useState<RecordData|null>(null),[history,setHistory]=useState<unknown>(null),[revision,setRevision]=useState("1"),[pending,setPending]=useState<Pending|null>(null),[snap,setSnap]=useState<ChainSnapshot|null>(null),[busy,setBusy]=useState(""),[error,setError]=useState(""),[message,setMessage]=useState(""),[fee,setFee]=useState("");
 const lock=useRef(false),disconnected=useRef(true);
 useEffect(()=>{try{const p=localStorage.getItem(storageKey);if(p){const item=JSON.parse(p) as Pending;if(/^0x[0-9a-fA-F]{64}$/.test(item.hash)&&validId(item.id)){setPending(item);setId(item.id);}}}catch{}},[]);
 useEffect(()=>{const provider=getInjectedProvider();const change=()=>{if(!disconnected.current)getWalletSession().then(setWallet).catch(()=>setWallet(null));};provider?.on?.("accountsChanged",change);provider?.on?.("chainChanged",change);return()=>{provider?.removeListener?.("accountsChanged",change);provider?.removeListener?.("chainChanged",change);};},[]);
 async function run(label:string,fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(label);setError("");setMessage("");try{await fn();}catch(e){setError(e instanceof Error?e.message:String(e));}finally{lock.current=false;setBusy("");}}
 function persist(p:Pending|null){setPending(p);try{if(p)localStorage.setItem(storageKey,JSON.stringify(p));else localStorage.removeItem(storageKey);}catch{}}
 async function read(cid:string){if(!configured||!validId(cid))throw Error("Enter a valid case ID and configure the deployed contract.");const r=parseRecord(await publicRead(ADDRESS,"get_case",[cid]));setRecord(r);return r;}
 async function verify(p:Pending){
  setBusy("Checking transaction status");
  for(let i=0;i<80;i++){
   const res=await fetch("/api/tx-status?hash="+encodeURIComponent(p.hash),{cache:"no-store"});
   if(!res.ok)throw Error("RPC status unavailable. Resume using the saved hash; do not resend.");
   const s=await res.json() as ChainSnapshot;setSnap(s);
   if(s.terminalFailure){persist(null);throw Error(s.message+" Check the case before retrying.");}
   if(s.verified){
    const r=await read(p.id);
    if(r.owner.toLowerCase()!==p.signer.toLowerCase()||!matches(r,p.values)||r.revision!==p.revision||(p.method==="assess"&&r.status==="PENDING"))throw Error("Finalized receipt found, but expected state not verified. Do not resend.");
    if(p.method==="assess"){const h=JSON.parse(await publicRead(ADDRESS,"get_revision",[p.id,p.revision]));if(JSON.stringify(h)!==JSON.stringify(JSON.parse(r.evidence)))throw Error("History mismatch.");setHistory(h);}
    persist(null);setMessage("FINALIZED · CONSENSUS ACCEPTED · EXECUTION SUCCESS · STATE VERIFIED");return;
   }
   await new Promise(r=>setTimeout(r,3500));
  }
  throw Error("Finalization not confirmed within this polling session. Resume the saved transaction; never blindly resend.");
 }
 async function write(method:"open_case"|"assess"){
  if(!wallet||!configured||pending)throw Error("Connect the wallet, configure the contract, and resolve pending transactions.");
  const signer=wallet.account;let cid=id,expected=0,args:(string|number)[],bound:string[];
  if(method==="open_case"){
   bound=values.map(v=>v.trim());if(bound.some(v=>!v))throw Error("Complete all evidence identity fields.");
   cid=crypto.randomUUID().replace(/-/g,"");setId(cid);setRecord(null);setHistory(null);args=[cid,...bound];
  }else{
   const r=await read(cid);if(r.owner.toLowerCase()!==signer.toLowerCase())throw Error("Only the case owner can assess.");
   expected=r.revision+1;bound=config.fields.map(f=>String(r[f.key]));args=[cid,r.revision];
  }
  setSnap(null);setFee("");const hash=await submitWrite(ADDRESS,method,args,signer,setFee);
  const p:Pending={hash,id:cid,method,revision:expected,signer,values:bound};persist(p);await verify(p);
 }
 return <main><header><span className="brand">{config.name}</span><div className="row"><small>Studionet · Test GEN only</small><a href="/v2">V2 workspace ↗</a>{wallet?<><small>{wallet.account.slice(0,6)}…{wallet.account.slice(-4)}</small><button className="secondary" disabled={!!busy} onClick={()=>{disconnected.current=true;setWallet(null);}}>Disconnect</button></>:<button disabled={!!busy||!configured} onClick={()=>run("Connecting wallet",async()=>{disconnected.current=false;setWallet(await connectWallet());})}>Connect wallet</button>}</div></header>
 <section className="hero"><span className="eyebrow">EVIDENCE FIRST / GENLAYER</span><h1>{config.headline}</h1><p>{config.description}</p><a href={config.source} target="_blank" rel="noreferrer">Official evidence source ↗</a></section>
 {!configured&&<div className="notice">DEVELOPMENT PREVIEW — no deployed contract configured. Signing is disabled; no live results are claimed.</div>}
 <div className="steps">{[["01","Anchor","Bind exact subject and case owner."],["02","Assess","Validators retrieve official evidence independently."],["03","Verify","Read the finalized state and immutable revision."]].map(([n,t,d])=><div className="card" key={n}><span className="eyebrow">{n}</span><h2>{t}</h2><p>{d}</p></div>)}</div>
 <div className="notice">{config.warning} All input and outcomes are public. Never enter sensitive information.</div>
 <div className="workspace"><section className="card"><h2>Open an evidence case</h2>{config.fields.map((f,i)=><label key={f.key}>{f.label}<input value={values[i]} placeholder={f.placeholder} maxLength={f.max} disabled={!!busy||!!pending} onChange={e=>setValues(v=>v.map((x,j)=>j===i?e.target.value:x))}/></label>)}<button disabled={!!busy||!!pending||!wallet||!configured} onClick={()=>run("Preparing wallet signature",()=>write("open_case"))}>Sign open case</button></section>
 <section className="card"><h2>Review workspace</h2><label>Case ID<input value={id} maxLength={32} disabled={!!busy||!!pending} onChange={e=>{setId(e.target.value.trim());setRecord(null);setHistory(null);}}/></label><div className="row"><button className="secondary" disabled={!!busy||!configured} onClick={()=>run("Reading case",async()=>{await read(id);setMessage("Live state read; no transaction signed.");})}>Read case</button><button disabled={!!busy||!!pending||!wallet||!record||!configured||record.owner.toLowerCase()!==wallet.account.toLowerCase()} onClick={()=>run("Preparing assessment signature",()=>write("assess"))}>Assess current evidence</button></div>
 {record&&<><h2 style={{marginTop:20}}>{record.status}</h2><small>Revision {record.revision} · Owner {record.owner}</small><pre>{JSON.stringify(record,null,2)}</pre><label>Historical revision<input type="number" min="1" step="1" value={revision} onChange={e=>setRevision(e.target.value)}/></label><button className="secondary" disabled={!!busy} onClick={()=>run("Reading history",async()=>{const n=Number(revision);if(!Number.isSafeInteger(n)||n<1||n>record.revision)throw Error("Invalid revision.");setHistory(JSON.parse(await publicRead(ADDRESS,"get_revision",[id,n])));})}>Read revision</button>{history!==null&&<pre>{JSON.stringify(history,null,2)}</pre>}</>}</section></div>
 {(busy||pending||message||error)&&<section className="card" aria-live="polite" style={{marginTop:16}}><h2>Transaction activity</h2>{busy&&<p><span className="spinner"/>{busy}</p>}{fee&&<p>Estimated fee: {fee} test GEN</p>}{pending&&<><p style={{overflowWrap:"anywhere"}}>Submitted hash: {pending.hash}</p><p>Case: {pending.id}</p><button disabled={!!busy} onClick={()=>run("Resuming transaction",()=>verify(pending))}>Resume verification</button></>}{snap&&<><p>{snap.message}</p><p style={{overflowWrap:"anywhere"}}>Transaction hash: {snap.hash}</p></>}{message&&<p className="ok">{message}</p>}{error&&<p role="alert" className="error">{error}</p>}</section>}
 <footer><a href={"https://github.com/bearbaba/"+config.name}>Open source ↗</a> {configured&&<><span> · </span><a href={"https://explorer-studio.genlayer.com/address/"+ADDRESS}>Contract explorer ↗</a></>}<p>Research prototype. No automatic inventory release, deployment approval or real-world payment.</p></footer></main>
}
