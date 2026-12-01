import type {ChainSnapshot} from "./tx-status";
export const retryDelay=(failures:number,attempt:number)=>Math.min(60000,Math.max(attempt>=60?30000:5000,5000*2**Math.min(failures,4)));
export async function watchTransaction(options:{
 hash:string;load:()=>Promise<ChainSnapshot>;readback:()=>Promise<void>;
 progress:(message:string,phase:string)=>void;wait:(ms:number)=>Promise<void>
}):Promise<ChainSnapshot>{
 let failures=0,attempt=0,confirmed:ChainSnapshot|null=null;
 for(;;){
  attempt++;
  try{
   const s:ChainSnapshot=confirmed??await options.load();
   if(!s||typeof s.hash!=="string"||s.hash.toLowerCase()!==options.hash.toLowerCase()||typeof s.verified!=="boolean"||typeof s.terminalFailure!=="boolean")throw Error("Invalid transaction snapshot");
   if(s.terminalFailure)return s;
   if(s.verified){
    if(!s.finalized)throw Error("Inconsistent receipt");
    confirmed=s;
    options.progress("Consensus receipt confirmed. Checking the committed contract state…","Verifying state");
    await options.readback();
    return s;
   }
   failures=0;options.progress(s.message,"Awaiting finalization");
  }catch(e){
   failures++;
   const seconds=retryDelay(failures,attempt)/1000;
   options.progress(confirmed?"Receipt confirmed; state readback not verified yet. Retrying in "+seconds+"s. Do not resend.":"Network temporarily unavailable. Automatically retrying in "+seconds+"s. Do not resend.",confirmed?"Retrying state read":"Reconnecting to RPC");
  }
  await options.wait(retryDelay(failures,attempt));
 }
}
