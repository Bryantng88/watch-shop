import assert from "node:assert/strict";
import test from "node:test";
import type {DB} from "@/server/db/client";
import {technicalCaseOwners} from "./technical-case-owners.repo";

test("uses the assigned technician and linked vendor account, never a name match",async()=>{
 let calls=0;
 const db={technicalIssue:{findMany:async(args:{where:{id:{in:string[]}}})=>{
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
 assert.deepEqual(result.get("unassigned"),{id:null,label:"Kỹ thuật",kind:"INTERNAL",avatarUrl:null});
 assert.deepEqual(result.get("missing-vendor"),{id:null,label:"Chưa gán NCC",kind:"UNASSIGNED",avatarUrl:null});
 assert.equal(result.get("another-page"),undefined);
});

test("empty page does not fetch identities",async()=>{
 const db={technicalIssue:{findMany:()=>{throw Error("unexpected query");}}} as unknown as DB;
 assert.equal((await technicalCaseOwners(db,[])).size,0);
});
