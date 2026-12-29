import assert from "node:assert/strict";
import test from "node:test";
import type {DB} from "@/server/db/client";
import {currentInternalTechnician,operatingTechnicianId} from "./technical-operator.repo";

test("sole active technician fallback never chooses between multiple users",async()=>{
 for(const users of [[],[{id:"dat",name:"Đạt",avatarUrl:"/dat"}],[{id:"dat"},{id:"other"}]]){
  const db={user:{findMany:async(args:unknown)=>{assert.deepEqual(args,{where:{isActive:true,roles:{some:{name:"TECHNICIAN"}}},take:2,select:{id:true,name:true,avatarUrl:true}});return users;}}} as unknown as DB;
  assert.equal(await currentInternalTechnician(db),users.length===1?users[0]:null);
 }
});
test("operation attribution requires the exact active technician actor",async()=>{
 let calls=0;
 const db={user:{findFirst:async(args:{where:{id:string}})=>{calls++;assert.deepEqual(args.where,{id:args.where.id,isActive:true,roles:{some:{name:"TECHNICIAN"}}});return ["dat","second"].includes(args.where.id)?{id:args.where.id}:null;}}} as unknown as DB;
 assert.equal(await operatingTechnicianId(db,null),undefined);assert.equal(calls,0);
 assert.equal(await operatingTechnicianId(db,"dat"),"dat");assert.equal(await operatingTechnicianId(db,"second"),"second");
 assert.equal(await operatingTechnicianId(db,"admin"),undefined);
});
