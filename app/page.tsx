"use client";
import {useState,useEffect,useRef} from "react";
import {connectWallet,getWalletSession,getInjectedProvider,publicRead,submitWrite,type WalletSession} from "../lib/genlayer";
import {config} from "../lib/config";
import type {ChainSnapshot} from "../lib/tx-status";
const T=process.env.NEXT_PUBLIC_TRIBUNAL_ADDRESS||"0x6596C963058A98F42498f7970B2f18da6B249eCb", G=process.env.NEXT_PUBLIC_GATE_ADDRESS||"0xB607e25b3Ca549aA1eFffC1e2568C9b94A2A4558";
const validAddress=(s:string)=>/^0x[0-9a-fA-F]{40}$/.test(s)&&!/^0x0{40}$/.test(s);
const ready=[T,G].every(validAddress)&&new Set([T,G].map(x=>x.toLowerCase())).size===2;
const recall=config.name==="RECALLROUTE";
type Obj=Record<string,unknown>;
type Pending={hash:string;id:string;method:string;revision:number;expected:string;account:string;values?:string[];reviewer?:string;scopeHash?:string;decisionHash?:string};
const key=config.name+":v1:"+[T,G].join(":");
const parse=(s:string):Obj=>{const x=JSON.parse(s);if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Malformed contract response");return x;};
const lower=(v:unknown)=>String(v??"").toLowerCase();
const validId=(v:string)=>/^[a-f0-9]{32}$/.test(v);
async function bindings(){
 if(!ready)throw Error("Two distinct deployed contract addresses are required.");
 const [t,g]=await Promise.all([publicRead(T,"get_protocol_version",[]),publicRead(G,"get_bindings",[])]);
 const b=parse(g),prefix=config.name.toLowerCase();
 if(t!==prefix+"-tribunal-v1"||lower(b.tribunal)!==lower(T))throw Error("Contract protocol or deployment binding mismatch; signing blocked.");
}
async function readState(id:string){
 if(!validId(id))throw Error("Enter an exact 32-character case ID.");
 await bindings();
 const [s,d]=await Promise.all([publicRead(T,"get_case",[id]),publicRead(T,"get_decision",[id])]);
 const scope=parse(s),decision=parse(d);
 if(scope.case_id!==id||typeof scope.scope_hash!=="string")throw Error("Case not found.");
 if(Object.keys(decision).length&&(decision.case_id!==id||decision.scope_hash!==scope.scope_hash||!Number.isSafeInteger(decision.revision)))throw Error("Decision does not match the anchored scope.");
 const rev=Number(decision.revision||0);
 const action=rev?parse(await publicRead(G,"get_record",[id,rev])):{};
 if(Object.keys(action).length&&(action.decision_hash!==decision.decision_hash||action.revision!==rev||action.case_id!==id))throw Error("Action record does not match decision.");
 return {scope,decision,action};
}
type State=Awaited<ReturnType<typeof readState>>;
export default function Page(){
 const [wallet,setWallet]=useState<WalletSession|null>(null),[id,setId]=useState(""),[reviewer,setReviewer]=useState(""),[values,setValues]=useState<string[]>(config.fields.map(()=>"")),[state,setState]=useState<State|null>(null),[pending,setPending]=useState<Pending|null>(null),[busy,setBusy]=useState(""),[msg,setMsg]=useState(""),[error,setError]=useState(""),[fee,setFee]=useState(""),[hash,setHash]=useState(""),[history,setHistory]=useState<Obj|null>(null),[historyRev,setHistoryRev]=useState("1");
 const lock=useRef(false),disconnected=useRef(true);
 useEffect(()=>{try{const p=JSON.parse(localStorage.getItem(key)||"null") as Pending|null;if(p&&validId(p.id)&&/^0x[0-9a-fA-F]{64}$/.test(p.hash)){setPending(p);setId(p.id);}}catch{}},[]);
 useEffect(()=>{const p=getInjectedProvider();const change=()=>{if(!disconnected.current)getWalletSession().then(setWallet).catch(()=>setWallet(null));};p?.on?.("accountsChanged",change);p?.on?.("chainChanged",change);return()=>{p?.removeListener?.("accountsChanged",change);p?.removeListener?.("chainChanged",change);};},[]);
 function persist(p:Pending|null){setPending(p);try{if(p)localStorage.setItem(key,JSON.stringify(p));else localStorage.removeItem(key);}catch{}}
 async function run(label:string,fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(label);setError("");setMsg("");try{await fn()}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy("");lock.current=false}}
 async function read(cid:string){const s=await readState(cid);setState(s);return s}
 async function verify(p:Pending){
  setBusy("Verifying GenLayer receipt");setHash(p.hash);
  for(let i=0;i<80;i++){
   const response=await fetch("/api/tx-status?hash="+encodeURIComponent(p.hash),{cache:"no-store"});
   if(!response.ok)throw Error("RPC unavailable. Resume the saved transaction; do not resend.");
   const s=await response.json() as ChainSnapshot;setMsg(s.message);
   if(s.terminalFailure){persist(null);throw Error(s.message);}
   if(s.verified){
    const r=await read(p.id);
    if(p.method==="open_case"){
      if(lower(r.scope.owner)!==lower(p.account)||lower(r.scope.reviewer)!==lower(p.reviewer)||!config.fields.every((f,i)=>r.scope[f.key]===p.values?.[i]))throw Error("Scope readback mismatch.");
    }else if(p.method==="assess"){
      if(r.scope.scope_hash!==p.scopeHash||r.decision.revision!==p.revision||typeof r.decision.decision_hash!=="string")throw Error("Assessment readback mismatch.");
      const h=parse(await publicRead(T,"get_revision",[p.id,p.revision]));
      if(h.decision_hash!==r.decision.decision_hash)throw Error("Decision history mismatch.");setHistory(h);
    }else{
      const action=parse(await publicRead(G,"get_record",[p.id,p.revision]));
      if(action.status!==p.expected||action.decision_hash!==p.decisionHash)throw Error("Action readback mismatch.");
    }
    persist(null);setMsg("FINALIZED · CONSENSUS ACCEPTED · EXECUTION SUCCESS · STATE VERIFIED");return;
   }
   await new Promise(r=>setTimeout(r,3500));
  }
  throw Error("Finalization not confirmed. Resume the saved transaction; do not resend.");
 }
 async function write(method:string,expected="",actionArg?:string){
  if(!wallet||pending)throw Error("Connect wallet and resolve pending transaction first.");
  await bindings();const account=wallet.account;let cid=id,target="",args:(string|number)[]=[],rev=0,scopeHash="",decisionHash="",bound:string[]|undefined;
  if(method==="open_case"){
    if(!validAddress(reviewer)||lower(reviewer)===lower(account))throw Error("A distinct reviewer wallet is required.");
    bound=values.map(x=>x.trim());if(bound.some(x=>!x))throw Error("Complete all subject fields.");
    cid=crypto.randomUUID().replace(/-/g,"");setId(cid);setState(null);setHistory(null);target=T;args=[cid,...bound,reviewer.trim()];
  }else{
    const r=await read(cid);scopeHash=String(r.scope.scope_hash);decisionHash=String(r.decision.decision_hash||"");const current=Number(r.decision.revision||0);
    const owner=lower(r.scope.owner)===lower(account),review=lower(r.scope.reviewer)===lower(account);
    if(method==="assess"){if(!owner)throw Error("Owner required.");target=T;args=[cid,current];rev=current+1;}
    else{
      if(!current)throw Error("A current consensus decision is required.");
      const reviewMethod=method==="acknowledge_hold"||method==="approve_trial";
      if(reviewMethod?!review:method==="revoke_trial"?!(review||owner):!owner)throw Error("Wrong signer for this step.");
      target=G;rev=current;args=[cid,rev];if(actionArg)args.push(actionArg);
    }
  }
  setFee("");setHash("");const tx=await submitWrite(target,method,args,account,setFee);const p={hash:tx,id:cid,method,revision:rev,expected,account,values:bound,reviewer:method==="open_case"?reviewer.trim():undefined,scopeHash,decisionHash};persist(p);await verify(p);
 }
 const owner=!!wallet&&lower(state?.scope.owner)===lower(wallet.account),review=!!wallet&&lower(state?.scope.reviewer)===lower(wallet.account),rev=Number(state?.decision.revision||0),status=String(state?.action.status||""),supported=state?.decision.status==="SUPPORTED_FOR_REVIEWED_SCOPE",blocked=!!busy||!!pending||!ready;
 const button=(method:string,title:string,allowed:boolean,expected:string,arg?:string)=><button disabled={blocked||!allowed} onClick={()=>run("Preparing wallet signature",()=>write(method,expected,arg))}>{title}</button>;
 return <main><header><span className="brand">{config.name} / V1.0</span><div className="row"><small>Studionet only</small>{wallet?<><small>{wallet.account.slice(0,8)}…</small><button className="secondary" disabled={!!busy} onClick={()=>{disconnected.current=true;setWallet(null)}}>Disconnect</button></>:<button disabled={!!busy||!ready} onClick={()=>run("Connecting wallet",async()=>{disconnected.current=false;setWallet(await connectWallet())})}>Connect wallet</button>}</div></header><section className="hero"><span className="eyebrow">TWO CONTRACTS · TWO SIGNERS</span><h1>{config.headline}</h1><p>{config.description}</p></section>
 {!ready&&<div className="notice">V1.0 candidate · deployed addresses not configured. Writes are disabled.</div>}
 <div className="notice">{config.warning} {recall?"Acknowledgement is a declaration, not proof of physical action.":"A trial marker is not authorization to deploy production software."} Public testnet data only.</div>
 <div className="steps">{[[recall?"RecallTribunal":"PatchTribunal","Immutable scope and independent evidence consensus"],[recall?"RecallActionLedger":"DeploymentGate","Revision-bound dual-signature action"]].map(([t,d],i)=><div className="card" key={t}><span className="eyebrow">0{i+1}</span><h2>{t}</h2><p>{d}</p></div>)}</div>
 <div className="workspace"><section className="card"><h2>1. Anchor a case</h2><p><small>Historical terminated recall; not a current recall advisory. Mirror record supplies the candidate; official openFDA response must be checked by the contract. Control lot is synthetic and does not imply safety.</small></p><div className="row"><button className="secondary" disabled={blocked} onClick={()=>setValues(["F-0904-2020","Pure Planet Organic Parasite Cleanse 174g Glass Jar Item 52700","72746"])}>Load historical example</button><button className="secondary" disabled={blocked} onClick={()=>setValues(["F-0904-2020","Pure Planet Organic Parasite Cleanse 174g Glass Jar Item 52700","72747"])}>Load control case</button></div><p><a href="https://api.fda.gov/food/enforcement.json?search=recall_number%3A%22F-0904-2020%22&limit=2" target="_blank" rel="noreferrer">Source record ↗</a> · <a href="https://www.checkmyfood.net/recalls/organic-by-nature-inc" target="_blank" rel="noreferrer">Context ↗</a></p>{config.fields.map((f,i)=><label key={f.key}>{f.label}<input disabled={blocked} value={values[i]} placeholder={f.placeholder} maxLength={f.max} onChange={e=>setValues(v=>v.map((x,j)=>j===i?e.target.value:x))}/></label>)}<label>Reviewer wallet (different from owner)<input disabled={blocked} value={reviewer} maxLength={42} onChange={e=>setReviewer(e.target.value.trim())} placeholder="0x…"/></label>{button("open_case","Sign new case",!!wallet,"")}</section>
 <section className="card"><h2>2. Consensus workspace</h2><label>Case ID<input value={id} maxLength={32} disabled={!!busy||!!pending} onChange={e=>{setId(e.target.value.trim());setState(null);setHistory(null)}}/></label><div className="row"><button className="secondary" disabled={!!busy||!ready} onClick={()=>run("Reading pinned contracts",async()=>{await read(id);setMsg("On-chain state read.")})}>Read case</button>{button("assess","Assess evidence",owner,"")}</div>{state&&<><p>{owner?"Owner":review?"Reviewer":"Read-only visitor"} · Revision {rev}</p><pre>{JSON.stringify(state.scope,null,2)}</pre><h2>{String(state.decision.status||"PENDING")}</h2><pre>{JSON.stringify(state.decision,null,2)}</pre><label>Historical revision<input type="number" min="1" value={historyRev} onChange={e=>setHistoryRev(e.target.value)}/></label><button className="secondary" disabled={!!busy||!rev} onClick={()=>run("Reading history",async()=>{const n=Number(historyRev);if(!Number.isInteger(n)||n<1||n>rev)throw Error("Invalid revision");setHistory(parse(await publicRead(T,"get_revision",[id,n])))})}>Read immutable revision</button>{history&&<pre>{JSON.stringify(history,null,2)}</pre>}</>}</section></div>
 <section className="card" style={{marginTop:16}}><h2>3. {recall?"Protective action":"Trial approval"}</h2><p>Current revision: {rev||"not assessed"} · {status||"No action"}. Switch to the designated reviewer account to acknowledge or approve.</p><div className="row">{recall?<>{button("propose_hold","Propose quarantine",owner&&rev>0&&!status,"PROPOSED","QUARANTINE")}{button("propose_hold","Escalate to recall officer",owner&&rev>0&&!status,"PROPOSED","ESCALATE_TO_RECALL_OFFICER")}{button("acknowledge_hold","Acknowledge hold",review&&status==="PROPOSED","ACKNOWLEDGED")}</>:<>{button("request_trial","Request trial",owner&&supported&&!status,"REQUESTED")}{button("approve_trial","Approve trial",review&&supported&&status==="REQUESTED","APPROVED")}{button("consume_trial","Consume once",owner&&supported&&status==="APPROVED","CONSUMED")}{button("revoke_trial","Revoke", (owner||review)&&["REQUESTED","APPROVED"].includes(status),"REVOKED")}</>}</div>{state&&<pre>{JSON.stringify(state.action,null,2)}</pre>}</section>
 {(busy||pending||hash||msg||error)&&<section className="card" aria-live="polite"><h2>Transaction activity</h2>{busy&&<p><span className="spinner"/>{busy}</p>}{fee&&<p>Estimated fee: {fee} test GEN</p>}{(pending||hash)&&<p style={{overflowWrap:"anywhere"}}>{pending?.hash||hash}</p>}{pending&&<button disabled={!!busy} onClick={()=>run("Resuming",()=>verify(pending))}>Resume verification</button>}{msg&&<p>{msg}</p>}{error&&<p role="alert" className="error">{error}</p>}</section>}
 <footer><a href={"https://github.com/bearbaba/"+config.name+"/tree/main/contracts"}>V1.0 source ↗</a>{ready&&[T,G].map((x,i)=><span key={x}> · <a href={"https://explorer-studio.genlayer.com/address/"+x}>Contract {i+1}</a></span>)}</footer></main>
}
