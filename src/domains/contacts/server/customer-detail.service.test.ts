import assert from "node:assert/strict";
import test from "node:test";
import type { DB } from "@/server/db/client";
import { getCustomerDetail } from "./customer-detail.service";

test("full customer contact view selects public fields and never queries sales without permission", async () => {
  let sales = 0;
  const db = {customer:{findUnique:async (args: {where: unknown; select: Record<string,boolean>}) => {
    assert.deepEqual(args.where,{id:"c1"});
    assert.deepEqual(Object.keys(args.select).sort(),["id","name","phone","email","address","ward","district","city","createdAt","updatedAt"].sort());
    return {id:"c1",name:"An",phone:null,email:null,address:null,ward:"W",district:"D",city:"C",createdAt:new Date("2026-01-01T00:00:00Z"),updatedAt:new Date("2026-11-30T00:00:00Z")};
  }},order:{groupBy:async()=>{sales++;return [];}}} as unknown as DB;
  const restricted=await getCustomerDetail("c1",false,db);
  assert.equal(restricted?.ward,"W");
  assert.equal(restricted?.orderCount,undefined);
  assert.equal(restricted?.totalOrderValue,undefined);
  assert.equal(sales,0);
  const allowed=await getCustomerDetail("c1",true,db);
  assert.equal(allowed?.orderCount,0);
  assert.equal(allowed?.totalOrderValue,0);
  assert.equal(sales,1);
  assert.equal(allowed?.createdAt,"2026-01-01T00:00:00.000Z");
});

test("missing customer has no detail and no order lookup", async () => {
  const db={customer:{findUnique:async()=>null},order:{groupBy:async()=>{throw new Error("Must not query orders");}}} as unknown as DB;
  assert.equal(await getCustomerDetail("missing",true,db),null);
});
