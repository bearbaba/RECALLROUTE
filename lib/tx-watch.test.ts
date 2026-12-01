import assert from "node:assert/strict";
import {test} from "node:test";
import {watchTransaction,retryDelay} from "./tx-watch";
import type {ChainSnapshot} from "./tx-status";
const hash="0x"+"a".repeat(64);
const base:ChainSnapshot={hash,statusCode:1,status:"Pending",consensus:null,execution:null,finalized:false,verified:false,terminalFailure:false,message:"Pending"};
const done={...base,statusCode:7,status:"Finalized",finalized:true,verified:true,consensus:"MajorityAgree",execution:"FinishedWithReturn"};
test("RPC interruption recovers without resubmission; receipt is retained across failed state reads",async()=>{
 let loads=0,reads=0;const phases:string[]=[],delays:number[]=[];
 const result=await watchTransaction({hash,load:async()=>{loads++;if(loads===1)throw Error("503");return loads===2?base:done},readback:async()=>{if(++reads===1)throw Error("RPC unavailable")},progress:(_,phase)=>phases.push(phase),wait:async ms=>{delays.push(ms)}});
 assert.equal(result.verified,true);assert.equal(loads,3);assert.equal(reads,2);assert.deepEqual(delays,[10000,5000,10000]);assert.ok(phases.includes("Reconnecting to RPC"));assert.ok(phases.includes("Retrying state read"));
});
test("terminal failure never attempts state readback",async()=>{
 const result=await watchTransaction({hash,load:async()=>({...base,terminalFailure:true}),readback:async()=>{throw Error("unexpected")},progress:()=>{},wait:async()=>{throw Error("unexpected wait")}});
 assert.equal(result.terminalFailure,true);assert.equal(result.verified,false);
});
test("backoff is bounded and slows down long pending transactions",()=>{assert.equal(retryDelay(999,1),60000);assert.equal(retryDelay(0,60),30000)});
