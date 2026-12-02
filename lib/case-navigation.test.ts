import {test} from "node:test";
import assert from "node:assert/strict";
import {parseHandoff,caseDestination,handoffUrl} from "./case-navigation";
const id="62b5d032541349a6b4e34ddff4929d4c";
test("handoff accepts exact case ID only",()=>{
 assert.equal(parseHandoff("?case="+id),id);
 assert.equal(parseHandoff("?case=wrong"),null);
 assert.equal(parseHandoff("?case="+id+"a"),null);
 assert.equal(parseHandoff(""),null);
});
test("handoff round trips across browsers",()=>{
 const url=new URL(handoffUrl("https://recallroute-iota.vercel.app",id));
 assert.equal(parseHandoff(url.search),id);
 assert.throws(()=>handoffUrl(url.origin,"bad"));
});
test("retrieval preserves response and archive and chooses useful overview destination",()=>{
 assert.equal(caseDestination("action",true),"action");
 assert.equal(caseDestination("action",false),"action");
 assert.equal(caseDestination("history",true),"history");
 assert.equal(caseDestination("review",true),"review");
 assert.equal(caseDestination("overview",true),"action");
 assert.equal(caseDestination("overview",false),"review");
});
