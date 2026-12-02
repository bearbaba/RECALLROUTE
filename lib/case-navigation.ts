/** Read-only case navigation. A pending signed transaction takes priority over a shared link. */
export const validCaseId=(value:string)=>/^[a-f0-9]{32}$/.test(value);
export function parseHandoff(search:string):string|null{
 const id=new URLSearchParams(search).get("case")||"";
 return validCaseId(id)?id:null;
}
export function caseDestination(requested:string,hasAction:boolean):"review"|"action"|"history"{
 if(requested==="action"||requested==="history"||requested==="review")return requested;
 return hasAction?"action":"review";
}
export function handoffUrl(origin:string,id:string):string{
 if(!validCaseId(id))throw Error("Invalid case identifier.");
 const url=new URL("/",origin);url.searchParams.set("case",id);return url.toString();
}
