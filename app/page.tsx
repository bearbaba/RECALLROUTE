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
 const [tab,setTab]=useState("overview"),[binding,setBinding]=useState("Not checked");
 const lock=useRef(false),disconnected=useRef(true);
 useEffect(()=>{try{const p=JSON.parse(localStorage.getItem(key)||"null") as Pending|null;if(p&&validId(p.id)&&/^0x[0-9a-fA-F]{64}$/.test(p.hash)){setPending(p);setId(p.id);setTab("review");}else{const last=localStorage.getItem(key+":case");if(last&&validId(last))setId(last);}}catch{}},[]);
 useEffect(()=>{const p=getInjectedProvider();const change=()=>{if(!disconnected.current)getWalletSession().then(setWallet).catch(()=>setWallet(null));};p?.on?.("accountsChanged",change);p?.on?.("chainChanged",change);return()=>{p?.removeListener?.("accountsChanged",change);p?.removeListener?.("chainChanged",change);};},[]);
 function persist(p:Pending|null){setPending(p);try{if(p)localStorage.setItem(key,JSON.stringify(p));else localStorage.removeItem(key);}catch{}}
 async function run(label:string,fn:()=>Promise<void>){if(lock.current)return;lock.current=true;setBusy(label);setError("");setMsg("");try{await fn()}catch(e){setError(e instanceof Error?e.message:String(e))}finally{setBusy("");lock.current=false}}
 async function read(cid:string){const s=await readState(cid);setState(s);setBinding("Verified");try{localStorage.setItem(key+":case",cid)}catch{}return s}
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
    persist(null);setMsg("FINALIZED · CONSENSUS ACCEPTED · EXECUTION SUCCESS · STATE VERIFIED");if(p.method==="open_case")setTab("review");if(p.method==="assess")setTab("review");return;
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

 const nav=[["overview","Overview"],["create",recall?"New inventory case":"New patch case"],["review","Evidence review"],["action",recall?"Protective actions":"Trial approval"],["history","Audit trail"]];
 const stepLabel=nav.find(n=>n[0]===tab)?.[1]||"Overview";
 const statusLabel=String(state?.decision.status||"Not assessed");
 const evidence=state?.decision.evidence as Obj|undefined;
 const hasAction=!!status;
 const role=owner?"Owner":review?"Reviewer":wallet?"Connected observer":"Not connected";
 const detail=(obj:Obj)=> <details><summary>View raw on-chain record</summary><pre>{JSON.stringify(obj,null,2)}</pre></details>;
 const fields=(obj:Obj,keys?:string[])=> <dl className="kv">{(keys||Object.keys(obj)).filter(k=>obj[k]!==undefined).map(k=><div key={k}><dt>{k.replaceAll("_"," ")}</dt><dd>{typeof obj[k]==="object"?JSON.stringify(obj[k]):String(obj[k])}</dd></div>)}</dl>;
 const navigate=(next:string)=>{setTab(next);if(typeof window!=="undefined")window.scrollTo({top:0,behavior:"auto"});};
 const readButton=<button className="secondary" disabled={!!busy||!ready||!validId(id)} onClick={()=>run("Reading pinned contracts",async()=>{await read(id);setMsg("On-chain state read.")})}>Read case</button>;
 const caseInput=<label>Case ID<input value={id} maxLength={32} placeholder="32-character case identifier" disabled={!!busy||!!pending} onChange={e=>{setId(e.target.value.trim());setState(null);setHistory(null)}}/></label>;
 const copyId=async()=>{try{await navigator.clipboard.writeText(id);setMsg("Case ID copied.")}catch{setError("Clipboard unavailable; select the case ID manually.")}};
 const contractNames=recall?["RecallTribunal","RecallActionLedger"]:["PatchTribunal","DeploymentGate"];
 return <div className="shell">
 <aside className="sidebar"><div className="logo"><div className="logo-mark">RR</div><div><strong>{config.name}</strong><small>Supply-chain assurance</small></div></div><div className="nav-caption">WORKSPACE</div><nav aria-label="Workspace navigation">{nav.map(([k,label],i)=><button key={k} className={"nav-button "+(tab===k?"active":"")} aria-current={tab===k?"page":undefined} onClick={()=>navigate(k)}><span className="num">{String(i+1).padStart(2,"0")}</span>{label}</button>)}</nav><div className="side-bottom"><span className="network-dot"/>Studionet · V1.0<a href={"https://github.com/bearbaba/"+config.name} target="_blank" rel="noreferrer">Source repository ↗</a><a href="https://studio.genlayer.com/" target="_blank" rel="noreferrer">GenLayer Studio ↗</a></div></aside>
 <main className="content"><header className="topbar"><div><strong>{stepLabel}</strong><small>GenLayer / Studionet workspace</small></div><div className="wallet-area">{wallet?<><span className="wallet-id" title={wallet.account}>{wallet.account.slice(0,6)}…{wallet.account.slice(-4)}</span><button className="secondary" disabled={!!busy} onClick={()=>{disconnected.current=true;setWallet(null)}}>Disconnect</button></>:<button disabled={!!busy||!ready} onClick={()=>run("Connecting wallet",async()=>{disconnected.current=false;setWallet(await connectWallet())})}>Connect wallet</button>}</div></header>
 <div className="body">
 {!ready&&<div className="notice">Contract addresses not configured. All writes are disabled.</div>}
 {tab==="overview"&&<>
 <section className="hero"><span className="eyebrow">Supply-chain assurance / V1.0</span><h1>From recall notice to accountable action.</h1><p>Match an inventory lot to official recall evidence and coordinate a protective response.</p><div className="row"><button onClick={()=>navigate("create")}>{recall?"Open inventory case":"Open patch case"}</button><button className="secondary" onClick={()=>navigate("review")}>Read existing case</button></div></section>
 <div className="stats"><div className="stat"><small>Intelligent Contracts</small><strong>02</strong><small>Configured addresses</small></div><div className="stat"><small>Contract binding</small><strong>{binding}</strong><small>Live read check</small></div><div className="stat"><small>Active revision</small><strong>{state?rev:"—"}</strong><small>{state?"Loaded case":"No case loaded"}</small></div></div>
 <div className="grid"><section className="card"><span className="eyebrow">Guided workflow</span><h2>Three steps. One accountable record.</h2><div className="workflow-list">{[["create",recall?"Seal inventory identity":"Seal patch scope","Set exact identifiers and a separate reviewer.",!!state],["review","Assess official evidence","Read the validator decision and its source evidence.",rev>0],["action",recall?"Record a protective action":"Approve a scoped trial","Complete the designated wallet handoff.",hasAction]].map(([k,t,d,done],i)=><div className="workflow-row" key={String(k)}><div className="step-index">0{i+1}</div><div><h3>{String(t)}</h3><p>{String(d)}</p></div><span className={"pill "+(done?"success":"")}>{done?"Recorded":"Open"}</span><button className="secondary" onClick={()=>navigate(String(k))} aria-label={"Open "+String(t)}>↗</button></div>)}</div></section>
 <section className="card"><span className="eyebrow">Network integrity</span><h2>Pinned contracts</h2><p>Verify protocol and linkage directly before writing.</p>{[T,G].map((addr,i)=><div className="contract-row" key={addr}><h3>{contractNames[i]}</h3><a className="mono" href={"https://explorer-studio.genlayer.com/address/"+addr} target="_blank" rel="noreferrer">{addr.slice(0,10)}…{addr.slice(-8)} ↗</a></div>)}<button className="secondary wide" disabled={!!busy||!ready} onClick={()=>run("Checking contract binding",async()=>{setBinding("Checking");try{await bindings();setBinding("Verified");setMsg("Live protocol and binding verified.")}catch(e){setBinding("Failed");throw e}})}>Verify contract binding</button></section></div></>}
 {tab==="create"&&<><div className="section-head"><div><span className="eyebrow">Step 01 / immutable scope</span><h1>{recall?"New inventory case":"New patch case"}</h1><p>Define what will be assessed. The exact scope and reviewer are immutable after signing.</p></div><span className="pill">{role}</span></div><div className="grid"><section className="card"><h2>Case details</h2><div className="helper"><p>Use a historical example or enter your own exact identifiers.</p><div className="row"><button className="secondary" disabled={blocked} onClick={()=>setValues(["F-0904-2020","Pure Planet Organic Parasite Cleanse 174g Glass Jar Item 52700","72746"])}>Load example</button><button className="secondary" disabled={blocked} onClick={()=>setValues(["F-0904-2020","Pure Planet Organic Parasite Cleanse 174g Glass Jar Item 52700","72747"])}>Load control</button></div></div><div className="form-grid">{config.fields.map((f,i)=><label key={f.key}>{f.label}<input disabled={blocked} value={values[i]} placeholder={f.placeholder} maxLength={f.max} onChange={e=>setValues(v=>v.map((x,j)=>j===i?e.target.value:x))}/></label>)}</div><label>Reviewer wallet<input disabled={blocked} value={reviewer} maxLength={42} onChange={e=>setReviewer(e.target.value.trim())} placeholder="0x… (different from owner)"/></label><p><small>Connect your owner wallet above. The reviewer must be a different nonzero address.</small></p>{button("open_case","Sign and create case",!!wallet&&validAddress(reviewer)&&lower(reviewer)!==lower(wallet?.account)&&values.every(v=>!!v.trim()),"")}</section><section className="card"><h2>Before signing</h2><p>Historical terminated recall; not a current advisory. The control lot is synthetic. Neither outcome certifies product safety.</p><div className="notice">{config.warning}</div><p><a href="https://api.fda.gov/food/enforcement.json?search=recall_number%3A%22F-0904-2020%22&limit=2" target="_blank" rel="noreferrer">Historical source ↗</a> · <a href="https://www.checkmyfood.net/recalls/organic-by-nature-inc" target="_blank" rel="noreferrer">Context ↗</a></p><h3>What happens next?</h3><p>A unique case ID is generated in your browser. The contract records the owner, reviewer and scope hash. After finalization you move to evidence review.</p></section></div></>}
 {tab==="review"&&<><div className="section-head"><div><span className="eyebrow">Step 02 / validator assessment</span><h1>Evidence review</h1><p>Retrieve the exact case, then assess the official source evidence.</p></div><span className="pill">{role}</span></div><div className="grid"><section className="card"><h2>Find case</h2>{caseInput}<div className="row">{readButton}<button className="secondary" disabled={!validId(id)} onClick={()=>void copyId()}>Copy ID</button>{button("assess",rev?"Reassess evidence":"Assess evidence",owner,"")}</div>{state?<><h3 style={{marginTop:20}}>Sealed scope</h3>{fields(state.scope,["case_id",...config.fields.map(f=>f.key),"owner","reviewer","scope_hash"])}</>:<div className="empty" style={{marginTop:16}}>No case loaded<p>Create a new case or read an existing ID.</p></div>}</section><section className="card"><h2>Consensus result</h2>{state?<><div className="decision"><span className="eyebrow">Revision {rev}</span><strong>{statusLabel.replaceAll("_"," ")}</strong></div>{evidence&&fields(evidence,["osv","vendor","reason","quote","digest","osv_digest","vendor_digest","source","osv_url","vendor_url"])}{rev>0&&detail(state.decision)}<div className="actions"><button disabled={!rev} onClick={()=>navigate("action")}>Continue to {recall?"protective actions":"trial approval"}</button></div></>:<div className="empty">No decision loaded<p>Evidence and revision appear after a case is read.</p></div>}<p style={{marginTop:14}}><small>{config.warning}</small></p></section></div></>}
 {tab==="action"&&<><div className="section-head"><div><span className="eyebrow">Step 03 / deterministic execution</span><h1>{recall?"Protective actions":"Trial approval"}</h1><p>Actions bind to the current decision hash and designated signer.</p></div><span className="pill">{role}</span></div><div className="grid"><section className="card"><h2>{recall?"Hold workflow":"Trial workflow"}</h2>{!state?<>{caseInput}<div className="row">{readButton}</div><div className="empty" style={{marginTop:16}}>Read a case to continue.</div></>:<><div className="decision"><span className="eyebrow">Revision {rev||"—"}</span><strong>{status||"No action recorded"}</strong><p>{statusLabel.replaceAll("_"," ")}</p></div><div className="actions">{recall?<>{button("propose_hold","Propose quarantine",owner&&rev>0&&!status,"PROPOSED","QUARANTINE")}{button("propose_hold","Escalate to recall officer",owner&&rev>0&&!status,"PROPOSED","ESCALATE_TO_RECALL_OFFICER")}{button("acknowledge_hold","Acknowledge hold",review&&status==="PROPOSED","ACKNOWLEDGED")}</>:<>{button("request_trial","Request trial",owner&&supported&&!status,"REQUESTED")}{button("approve_trial","Approve trial",review&&supported&&status==="REQUESTED","APPROVED")}{button("consume_trial","Consume once",owner&&supported&&status==="APPROVED","CONSUMED")}{button("revoke_trial","Revoke",(owner||review)&&["REQUESTED","APPROVED"].includes(status),"REVOKED")}</>}</div>{hasAction&&detail(state.action)}</>}</section><section className="card"><h2>Signer handoff</h2><p>Owner opens and assesses the case. The designated reviewer must use their own wallet account for approval or acknowledgement.</p>{state&&fields(state.scope,["owner","reviewer"])}<div className="notice" style={{marginTop:16}}>{recall?"Acknowledgement is a signed declaration, not proof of physical quarantine. No release action is available.":"A trial marker is not authorization to deploy production software. A newer decision invalidates older approval."}</div><button className="secondary" onClick={()=>navigate("review")}>Back to evidence</button></section></div></>}
 {tab==="history"&&<><div className="section-head"><div><span className="eyebrow">Evidence ledger</span><h1>Audit trail</h1><p>Retrieve immutable historical revisions, not inferred outcomes.</p></div></div><div className="grid"><section className="card"><h2>Query case</h2>{caseInput}{readButton}<label>Historical revision<input type="number" min="1" value={historyRev} onChange={e=>setHistoryRev(e.target.value)}/></label><button className="secondary" disabled={!!busy||!rev} onClick={()=>run("Reading history",async()=>{const n=Number(historyRev);if(!Number.isInteger(n)||n<1||n>rev)throw Error("Invalid revision");setHistory(parse(await publicRead(T,"get_revision",[id,n])))})}>Read immutable revision</button></section><section className="card"><h2>Stored record</h2>{history?<>{fields(history,["case_id","revision","status","scope_hash","decision_hash"])}{detail(history)}</>:<div className="empty">No revision selected</div>}</section></div></>}
 {(busy||pending||hash||msg||error)&&<section className={"card tx "+(error?"error-state":"")} aria-live="polite"><div className="row"><h2>Transaction activity</h2>{busy&&<span className="pill"><span className="spinner"/>{busy}</span>}</div>{fee&&<p>Estimated fee: {fee} test GEN</p>}{(pending||hash)&&<p className="mono"><a href={"https://explorer-studio.genlayer.com/tx/"+(pending?.hash||hash)} target="_blank" rel="noreferrer">{pending?.hash||hash} ↗</a></p>}{pending&&<button disabled={!!busy} onClick={()=>run("Resuming",()=>verify(pending))}>Resume verification</button>}{msg&&<p>{msg}</p>}{error&&<p role="alert" className="error">{error}</p>}</section>}
 <footer><span>V1.0 · Public testnet only · No mainnet actions</span><a href={"https://github.com/bearbaba/"+config.name+"/tree/main/contracts"} target="_blank" rel="noreferrer">Intelligent Contract source ↗</a></footer></div></main></div>
}
