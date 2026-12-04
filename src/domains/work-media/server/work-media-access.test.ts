import test from "node:test";
import assert from "node:assert/strict";
import type {DB} from "@/server/db/client";
import {authorizeWorkMedia} from "./work-media-access";
import {assertPersonalWorkAccess} from "@/domains/personal-work/server/personal-work.service";
function fixture(){
 const state:{child:"VIEWER"|"EDITOR"|null;parent:"VIEWER"|"EDITOR"|null;fail:boolean}={child:"VIEWER",parent:null,fail:false};
 const db={taskItem:{findFirst:async(args:{where:{id:string};include?:{checklists:{where:{id:string}}}})=>{
  if(state.fail)throw Error("database unavailable");
  if(args.where.id!=="work")return null;
  const entry=args.include?.checklists.where.id;
  return {id:"work",personalOwnerUserId:"owner",task:null,status:"TODO",checklistLockedAt:null,personalShares:state.parent?[{accessLevel:state.parent}]:[],checklists:entry?[{id:entry,personalShares:entry==="entry"&&state.child?[{accessLevel:state.child}]:[]}]:[]};
 }},taskItemChecklist:{findFirst:async(args:{where:{taskItemId:string;personalShares:{some:{userId:string}}}})=>{
  assert.equal(args.where.personalShares.some.userId,"recipient");return args.where.taskItemId==="work"&&state.child?{id:"entry"}:null;
 }}} as unknown as DB;
 return {state,db,auth:{id:"recipient"}};
}
for(const level of ["VIEWER","EDITOR"] as const)test(`${level} child recipient reads common attachments without parent/sibling/mutation access`,async()=>{
 const {state,db,auth}=fixture();state.child=level;
 const result=await authorizeWorkMedia({workId:"work"},auth,false,db);
 assert.equal(result.ownerType,"TASK_ITEM");assert.equal(result.ownerId,"work");assert.equal(result.canEdit,false);
 await assert.rejects(()=>assertPersonalWorkAccess("work",auth,"VIEW",db));
 await assert.rejects(()=>authorizeWorkMedia({workId:"work"},auth,true,db));
 await assert.rejects(()=>authorizeWorkMedia({workId:"work",entryId:"sibling"},auth,false,db));
 state.child=null;await assert.rejects(()=>authorizeWorkMedia({workId:"work"},auth,false,db));
 state.parent="VIEWER";assert.equal((await authorizeWorkMedia({workId:"work"},auth,false,db)).canEdit,false);
});
test("unrelated work, anonymous requests and database errors never gain fallback access",async()=>{
 const {state,db,auth}=fixture();
 await assert.rejects(()=>authorizeWorkMedia({workId:"other"},auth,false,db));
 await assert.rejects(()=>authorizeWorkMedia({workId:"work"},{},false,db));
 state.fail=true;await assert.rejects(()=>authorizeWorkMedia({workId:"work"},auth,false,db),/database unavailable/);
});
