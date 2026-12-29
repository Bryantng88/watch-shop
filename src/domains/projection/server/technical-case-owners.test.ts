import assert from "node:assert/strict";
import test from "node:test";
import type {DB} from "@/server/db/client";
import {technicalCaseOwners} from "./technical-case-owners.repo";

test("uses the assigned technician and linked vendor account, never a name match",async()=>{
 let calls=0;
 const db={user:{findMany:async()=>[]},technicalIssue:{findMany:async(args:{where:{id:{in:string[]}}})=>{
  calls++;assert.deepEqual(args.where,{id:{in:["internal","vendor","unassigned","missing-vendor"]}});
  return [
   {id:"internal",actionMode:"INTERNAL",technicianId:"staff",vendorId:null,user:{id:"staff",name:"Đạt",avatarUrl:"/staff-avatar"},vendor:null},
   {id:"vendor",actionMode:"VENDOR",technicianId:null,vendorId:"vendor-ti",user:null,vendorNameSnap:"Tên cũ",vendor:{id:"vendor-ti",name:"Tí",technicalAccount:{user:{id:"external-ti",name:"Trần Bình Tí",avatarUrl:"/ti-avatar"}}}},
   {id:"unassigned",actionMode:"INTERNAL",technicianId:null,vendorId:null,user:null,vendor:null},
   {id:"missing-vendor",actionMode:"VENDOR",technicianId:null,vendorId:null,vendorNameSnap:null,user:{name:"Không được dùng",avatarUrl:"/wrong"},vendor:null},
  ];
 }}} as unknown as DB;
 const result=await technicalCaseOwners(db,["internal","vendor","unassigned","internal","missing-vendor"]);
 assert.equal(calls,1,"one batched identity read for the page");
 assert.deepEqual(result.get("internal"),{id:"staff",label:"Đạt",kind:"INTERNAL",avatarUrl:"/staff-avatar"});
 assert.deepEqual(result.get("vendor"),{id:"vendor-ti",label:"Tí",kind:"VENDOR",avatarUrl:"/ti-avatar"});
 assert.deepEqual(result.get("unassigned"),{id:null,label:"Chưa gán kỹ thuật",kind:"INTERNAL",avatarUrl:null});
 assert.deepEqual(result.get("missing-vendor"),{id:null,label:"Chưa gán NCC",kind:"UNASSIGNED",avatarUrl:null});
 assert.equal(result.get("another-page"),undefined);
});

test("empty page does not fetch identities",async()=>{
 const db={user:{findMany:async()=>[]},technicalIssue:{findMany:()=>{throw Error("unexpected query");}}} as unknown as DB;
 assert.equal((await technicalCaseOwners(db,[])).size,0);
});

test("unassigned internal rows use only a sole active technician, without mutating source",async()=>{
 for(const users of [[{id:"dat",name:"Đạt",avatarUrl:"/dat"}],[{id:"dat"},{id:"other"}]]){
  let reads=0;
  const db={user:{findMany:async()=>{reads++;return users;}},technicalIssue:{findMany:async()=>[
   {id:"a",actionMode:"INTERNAL",technicianId:null,user:null},
   {id:"b",actionMode:"INTERNAL",technicianId:null,user:null},
  ]}} as unknown as DB;
  const owners=await technicalCaseOwners(db,["a","b"]);assert.equal(reads,1);
  assert.equal(owners.get("a")?.id,users.length===1?"dat":null);
  assert.equal(owners.get("a")?.label,users.length===1?"Đạt":"Chưa gán kỹ thuật");
 }
});
