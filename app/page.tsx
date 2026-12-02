"use client";
import {useState,useEffect,useRef} from "react";
import {connectWallet,getWalletSession,getInjectedProvider,publicRead,submitWrite,type WalletSession} from "../lib/genlayer";
import {config} from "../lib/config";
import type {ChainSnapshot} from "../lib/tx-status";
import {watchTransaction} from "../lib/tx-watch";
import {validCaseId,parseHandoff,caseDestination,handoffUrl} from "../lib/case-navigation";
const T=process.env.NEXT_PUBLIC_TRIBUNAL_ADDRESS||"0x6596C963058A98F42498f7970B2f18da6B249eCb", G=process.env.NEXT_PUBLIC_GATE_ADDRESS||"0xB607e25b3Ca549aA1eFffC1e2568C9b94A2A4558";
const validAddress=(s:string)=>/^0x[0-9a-fA-F]{40}$/.test(s)&&!/^0x0{40}$/.test(s);
const ready=[T,G].every(validAddress)&&new Set([T,G].map(x=>x.toLowerCase())).size===2;
const recall=config.name==="RECALLROUTE";
type Obj=Record<string,unknown>;
type Pending={hash:string;id:string;method:string;revision:number;expected:string;account:string;values?:string[];reviewer?:string;scopeHash?:string;decisionHash?:string};
const key=config.name+":v1:"+[T,G].join(":");
const parse=(s:string):Obj=>{const x=JSON.parse(s);if(!x||typeof x!=="object"||Array.isArray(x))throw Error("Malformed contract response");return x;};
const lower=(v:unknown)=>String(v??"").toLowerCase();
const validId=validCaseId;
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
 const [tab,setTab]=useState("overview"),[binding,setBinding]=useState("Not checked"),[recent,setRecent]=useState<string[]>([]);
 const lock=useRef(false),disconnected=useRef(true);
 useEffect(()=>{try{const p=JSON.parse(localStorage.getItem(key)||"null") as Pending|null;if(p&&validId(p.id)&&/^0x[0-9a-fA-F]{64}$/.test(p.hash)){setPending(p);setId(p.id);setTab(p.method==="open_case"||p.method==="assess"?"review":"action");}else{const shared=parseHandoff(window.location.search);const last=shared||localStorage.getItem(key+":case");if(last&&validId(last)){setId(last);void run(shared?"Retrieving shared case":"Restoring last case",async()=>{const r=await read(last);setTab(caseDestination(shared?"action":"overview",Object.keys(r.action).length>0));setMsg("Case retrieved from Studionet.")})}}const ids=JSON.parse(localStorage.getItem(key+":recent")||"[]");if(Array.isArray(ids))setRecent(ids.filter((x:unknown)=>typeof x==="string"&&validId(x)).slice(0,20));}catch{}},[]);
 useEffect(()=>{const p=getInjectedProvider();const change=()=>{if(!disconnected.current)getWalletSession().then(setWallet).catch(()=>setWallet(null));};p?.on?.("accountsChanged",change);p?.on?.("chainChanged",change);return()=>{p?.removeListener?.("accountsChanged",change);p?.removeListener?.("chainChanged",change);};},[]);
 function persist(p:Pending|null){setPending(p);try{if(p)localStorage.setItem(key,JSON.stringify(p));else localStorage.removeItem(key);}catch{}}
 async function run(label:string,fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(label);setError("");setMsg("");try{await fn()}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy("");lock.current=false}}
 async function read(cid:string){const s=await readState(cid);setState(s);setBinding("Verified");try{localStorage.setItem(key+":case",cid);const old=JSON.parse(localStorage.getItem(key+":recent")||"[]");const list=[cid,...(Array.isArray(old)?old.filter((x:unknown)=>typeof x==="string"&&validId(x)&&x!==cid):[])].slice(0,20);localStorage.setItem(key+":recent",JSON.stringify(list));setRecent(list)}catch{}return s}
 async function verify(p:Pending){
  setBusy("Awaiting finalization");setHash(p.hash);setId(p.id);
  const result=await watchTransaction({hash:p.hash,
   load:async()=>{const response=await fetch("/api/tx-status?hash="+encodeURIComponent(p.hash),{cache:"no-store",signal:AbortSignal.timeout(45000)});if(!response.ok)throw Error("RPC unavailable");return await response.json() as ChainSnapshot},
   progress:(message,phase)=>{setBusy(phase);setMsg(message);setError("")},
   wait:ms=>new Promise<void>(resolve=>setTimeout(resolve,document.hidden?Math.max(ms,30000):ms)),
   readback:async()=>{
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

   }
  });
  if(result.terminalFailure){persist(null);throw Error(result.message)}
  persist(null);setMsg("FINALIZED · CONSENSUS ACCEPTED · EXECUTION SUCCESS · STATE VERIFIED");setTab(p.method==="open_case"||p.method==="assess"?"review":"action");
 }
 // Resume the existing hash automatically after refresh; never submit from this effect.
 useEffect(()=>{if(pending&&!lock.current)void run("Resuming saved transaction",()=>verify(pending));},[pending]);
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


 const decision=String(state?.decision.status||"");
 const evidence=state?.decision.evidence as Obj|undefined;
 const role=owner?"Case owner":review?"Assigned reviewer":wallet?"Observer":"Wallet disconnected";
 const go=(next:string)=>{setTab(next);window.scrollTo({top:0,behavior:"auto"})};
 const load=(cid:string)=>run("Retrieving on-chain case",async()=>{setState(null);setHistory(null);setHash("");setFee("");setId(cid);const r=await read(cid);setTab(caseDestination(tab,Object.keys(r.action).length>0));setMsg("Case retrieved from Studionet.")});
 const stages=[{title:"Inventory registered",desc:"Immutable product, lot and reviewer",done:!!state},{title:"Notice evaluated",desc:"FDA evidence and validator decision",done:rev>0},{title:"Protective response proposed",desc:"Owner records quarantine or escalation",done:!!status},{title:"Reviewer acknowledgement",desc:"Second wallet confirms the recorded response",done:status==="ACKNOWLEDGED"}];
 const show=(v:unknown)=>String(v??"—");
 const raw=(v:Obj)=><details><summary>Inspect original on-chain record</summary><pre>{JSON.stringify(v,null,2)}</pre></details>;
 const caseSearch=<div className="lookup"><label htmlFor="lookup-id">Case identifier</label><div className="input-row"><input id="lookup-id" value={id} maxLength={32} disabled={!!busy||!!pending} placeholder="Paste 32-character case ID" onChange={e=>{setId(e.target.value.trim());setState(null);setHistory(null)}}/><button className="outline" disabled={blocked||!validId(id)} onClick={()=>load(id)}>Retrieve →</button></div></div>;
 const copyId=async()=>{try{await navigator.clipboard.writeText(id);setMsg("Case identifier copied.")}catch{setError("Clipboard unavailable.")}};
 const copyHandoff=async()=>{try{await navigator.clipboard.writeText(handoffUrl(window.location.origin,id));setMsg("Reviewer handoff link copied. Open it in the assigned reviewer browser.")}catch{setError("Clipboard unavailable. Copy the case identifier instead.")}};
 return <div className="operations">
 <header className="mast"><div className="identity"><div className="symbol" aria-hidden="true"><svg viewBox="0 0 40 40" width="35" height="35"><path d="M9 12h22v16H9zM9 12l11-6 11 6M20 12v16M14 32h12" fill="none" stroke="currentColor" strokeWidth="2" strokeLinejoin="round"/><circle cx="31" cy="28" r="5" fill="#f0a354" stroke="#142b27" strokeWidth="2"/></svg></div><div><strong>recall<span>route</span></strong><small>INCIDENT RESPONSE DESK</small></div></div><div className="mast-right"><span className="network"><i/> Studionet</span>{wallet?<><span className="account" title={wallet.account}>{wallet.account.slice(0,6)}…{wallet.account.slice(-4)}</span><button className="outline" disabled={!!busy} onClick={()=>{disconnected.current=true;setWallet(null)}}>Disconnect</button></>:<button disabled={!!busy||!ready} onClick={()=>run("Connecting wallet",async()=>{disconnected.current=false;setWallet(await connectWallet())})}>Connect wallet</button>}</div></header>
 <div className="navigation"><nav aria-label="Incident desk">{[["overview","Case desk"],["create","Register lot"],["review","Assess notice"],["action","Response"],["history","Evidence archive"]].map(([k,label])=><button key={k} aria-current={tab===k?"page":undefined} className={tab===k?"selected":""} onClick={()=>go(k)}>{label}</button>)}</nav><span className="version">V1.0 / TESTNET</span></div>
 <main className="frame">
 {!ready&&<div className="caution">Contract addresses not configured. All writes are disabled.</div>}
 <div className="desk">
 <article className="work">
 {tab==="overview"&&<><div className="opening"><div><span className="kicker">FOOD RECALL COORDINATION / 01</span><h1>Recall response<br/>starts with the lot.</h1><p>Trace a reported inventory lot to an official FDA notice. Assign an accountable response, not a safety verdict.</p></div><button onClick={()=>go("create")}>＋ Register inventory</button></div><section className="paper"><div className="section-title"><h2>Find an incident</h2><span className="tag">ON-CHAIN LOOKUP</span></div>{caseSearch}<div className="section-title separated"><h2>Recently viewed</h2><small>On this browser only</small></div><div className="table-wrap"><table><thead><tr><th>Case ID</th><th>Local record</th><th/></tr></thead><tbody>{recent.length?recent.map(cid=><tr key={cid}><td className="mono">{cid.slice(0,12)}…{cid.slice(-6)}</td><td>Previously retrieved</td><td><button className="text-button" disabled={blocked} onClick={()=>load(cid)}>Open ↗</button></td></tr>):<tr><td colSpan={3} className="empty">No recently viewed cases. Register an inventory lot or retrieve an existing case.</td></tr>}</tbody></table></div></section><div className="notice-strip"><strong>Protective actions only.</strong><span>Neither a match nor an unknown result authorizes release of stock.</span></div></>}
 {tab==="create"&&<><div className="heading"><span className="kicker">INTAKE / LOT REGISTRATION</span><h1>Register inventory</h1><p>Enter the exact identifiers and assign a separate reviewer.</p></div><section className="paper form-paper"><div className="section-title"><h2>Inventory identity</h2><span className="tag">IMMUTABLE AFTER SIGNING</span></div><div className="example"><div><strong>Try a historical incident</strong><small>Terminated FDA recall, for demonstration only.</small></div><button className="outline" disabled={blocked} onClick={()=>setValues(["F-0904-2020","Pure Planet Organic Parasite Cleanse 174g Glass Jar Item 52700","72746"])}>Example</button><button className="outline" disabled={blocked} onClick={()=>setValues(["F-0904-2020","Pure Planet Organic Parasite Cleanse 174g Glass Jar Item 52700","72747"])}>Control</button></div>{config.fields.map((f,i)=><label key={f.key}>{f.label}<input disabled={blocked} value={values[i]} placeholder={f.placeholder} maxLength={f.max} onChange={e=>setValues(v=>v.map((x,j)=>j===i?e.target.value:x))}/></label>)}<div className="divider"/><h2>Accountability</h2><label>Reviewer wallet<input disabled={blocked} value={reviewer} maxLength={42} placeholder="0x… (different from owner)" onChange={e=>setReviewer(e.target.value.trim())}/></label><p className="muted">The reviewer must be a different nonzero wallet. All case inputs are public testnet data.</p><div className="form-end">{button("open_case","Sign inventory registration →",!!wallet&&validAddress(reviewer)&&lower(reviewer)!==lower(wallet?.account)&&values.every(v=>!!v.trim()),"")}</div></section><div className="caution">Historical example is not a current recall notice. The control lot is synthetic. <a href="https://api.fda.gov/food/enforcement.json?search=recall_number%3A%22F-0904-2020%22&limit=2" target="_blank" rel="noreferrer">FDA record ↗</a></div></>}
 {tab==="review"&&<><div className="heading"><span className="kicker">TRIAGE / OFFICIAL NOTICE</span><h1>Assess recall scope</h1><p>Check whether the exact product and lot are supported by FDA evidence.</p></div>{!state?<section className="paper">{caseSearch}</section>:<><section className="paper"><div className="section-title"><h2>{show(state.scope.recall_number)}</h2><span className="tag">REVISION {rev}</span></div><div className="lot">{show(state.scope.lot)}</div><p>{show(state.scope.product)}</p><div className="form-end">{button("assess",rev?"Reassess notice":"Assess official notice",owner,"")}<button className="outline" onClick={()=>void copyId()}>Copy case ID</button></div>{raw(state.scope)}</section><section className="paper"><div className="section-title"><h2>Evidence finding</h2><span className={"tag "+(decision?"alert":"")}>{decision||"NOT ASSESSED"}</span></div>{rev?<><p>{show(evidence?.reason)}</p><blockquote>{evidence?.quote?show(evidence.quote):"No supporting excerpt recorded."}</blockquote>{typeof evidence?.source==="string"&&evidence.source.startsWith("https://api.fda.gov/")&&<a href={evidence.source} target="_blank" rel="noreferrer">Open FDA source ↗</a>}<div className="form-end"><button onClick={()=>go("action")}>Plan protective response →</button></div>{raw(state.decision)}</>:<p className="empty">Assessment has not been recorded yet. The owner must sign the evidence review.</p>}</section></>}</>}
 {tab==="action"&&<><div className="heading"><span className="kicker">RESPONSE / HANDOFF</span><h1>Coordinate protection</h1><p>Choose the recorded action. The reviewer acknowledges the current decision.</p></div>{!state?<section className="paper">{caseSearch}</section>:<><div className="caution">Acknowledgement is a signed declaration, not evidence of physical quarantine. No release action is available.</div><section className="paper"><div className="section-title"><h2>Response order</h2><span className="tag alert">{status||"NOT PROPOSED"}</span></div><p>Current revision: {rev||"—"} · {decision||"Not assessed"}</p><div className="choice"><div><h3>Quarantine</h3><p>Record the proposed protective hold for this lot.</p></div>{button("propose_hold","Propose hold",owner&&rev>0&&!status,"PROPOSED","QUARANTINE")}</div><div className="choice"><div><h3>Escalation</h3><p>Refer an uncertain or affected lot to the recall officer.</p></div>{button("propose_hold","Escalate",owner&&rev>0&&!status,"PROPOSED","ESCALATE_TO_RECALL_OFFICER")}</div><div className="choice"><div><h3>Reviewer acknowledgement</h3><p>Switch to the assigned reviewer wallet to sign the handoff.</p>{owner&&status==="PROPOSED"&&<button className="text-button" disabled={blocked} onClick={()=>void copyHandoff()}>Copy reviewer handoff link ↗</button>}</div>{button("acknowledge_hold","Acknowledge",review&&status==="PROPOSED","ACKNOWLEDGED")}</div>{status&&raw(state.action)}</section></>}</>}
 {tab==="history"&&<><div className="heading"><span className="kicker">AUDIT / EVIDENCE ARCHIVE</span><h1>Evidence archive</h1><p>Inspect original immutable revisions and their evidence hashes.</p></div><section className="paper">{caseSearch}<label>Revision<input type="number" min="1" value={historyRev} onChange={e=>setHistoryRev(e.target.value)}/></label><button className="outline" disabled={!!busy||!rev} onClick={()=>run("Reading history",async()=>{const n=Number(historyRev);if(!Number.isInteger(n)||n<1||n>rev)throw Error("Invalid revision");setHistory(parse(await publicRead(T,"get_revision",[id,n])))})}>Retrieve revision</button>{history?<>{raw(history)}<pre>{JSON.stringify(history,null,2)}</pre></>:<p className="empty">No archived revision selected.</p>}</section></>}
 {(busy||pending||hash||msg||error)&&<section className={"paper tx "+(error?"failed":"")} aria-live="polite"><div className="section-title"><h2>Transaction record</h2>{busy&&<span className="tag"><i className="spinner"/>{busy}</span>}</div>{fee&&<p>Estimated fee: {fee} test GEN</p>}{(pending||hash)&&<a className="mono" href={"https://explorer-studio.genlayer.com/tx/"+(pending?.hash||hash)} target="_blank" rel="noreferrer">{pending?.hash||hash} ↗</a>}{pending&&!busy&&<div><button disabled={!!busy} onClick={()=>run("Resuming",()=>verify(pending))}>Resume verification</button></div>}{msg&&<p>{msg}</p>}{error&&<p className="error" role="alert">{error}</p>}</section>}
 </article>
 <aside className="inspector"><div className="rail-head"><span className="kicker">INCIDENT SIDEBAR</span><h2>Case file</h2><span className="tag">{role}</span></div>{state?<div className="rail-section"><small>CASE ID</small><div className="mono">{id}</div><button className="text-button" onClick={()=>void copyId()}>Copy identifier</button>{status==="PROPOSED"&&<><br/><button className="text-button" disabled={blocked} onClick={()=>void copyHandoff()}>Copy reviewer handoff link ↗</button></>}<small>LOT / NOTICE</small><h3>{show(state.scope.lot)}</h3><p>{show(state.scope.recall_number)}</p></div>:<div className="rail-section"><p>No incident selected. The timeline reflects the case you retrieve or create.</p></div>}<div className="rail-section"><h3>Response timeline</h3><ol className="timeline">{stages.map((s,i)=><li key={s.title} className={s.done?"done":""}><span className="node">{s.done?"✓":i+1}</span><div><strong>{s.title}</strong><small>{s.desc}</small></div></li>)}</ol></div>{state&&<div className="rail-section"><h3>Accountability</h3><small>OWNER</small><p className="mono">{show(state.scope.owner)}</p><small>REVIEWER</small><p className="mono">{show(state.scope.reviewer)}</p></div>}<div className="rail-section"><div className="section-title"><h3>Chain linkage</h3><span className="tag">{binding}</span></div><a href={"https://explorer-studio.genlayer.com/address/"+T} target="_blank" rel="noreferrer">RecallTribunal ↗</a><a href={"https://explorer-studio.genlayer.com/address/"+G} target="_blank" rel="noreferrer">RecallActionLedger ↗</a><button className="outline" disabled={blocked} onClick={()=>run("Checking contract binding",async()=>{setBinding("Checking");try{await bindings();setBinding("Verified");setMsg("Live protocol and binding verified.")}catch(e){setBinding("Failed");throw e}})}>Verify linkage</button></div></aside>
 </div><footer><span>RECALLROUTE / V1.0 · Public testnet only</span><a href="https://github.com/bearbaba/RECALLROUTE" target="_blank" rel="noreferrer">Open source ↗</a></footer></main></div>
}
