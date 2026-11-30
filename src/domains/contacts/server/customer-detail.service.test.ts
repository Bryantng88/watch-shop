import assert from "node:assert/strict";
import test from "node:test";
import type { DB } from "@/server/db/client";
import { getCustomerDetail } from "./customer-detail.service";
import { vendorTransactionsAccess } from "../shared/contact-access";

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

test("vendor financial reads intersect owner permissions and owner payment permissions",()=>{
  assert.equal(vendorTransactionsAccess({permissions:["PRODUCT_VIEW","PAYMENT_VIEW_ALL"]}),null);
  assert.equal(vendorTransactionsAccess({permissions:["SERVICE_VIEW"]}),null);
  assert.deepEqual(vendorTransactionsAccess({permissions:["SERVICE_VIEW","SERVICE_PAYMENT_VIEW"]}),{acquisitions:"none",services:true});
  assert.deepEqual(vendorTransactionsAccess({permissions:["WATCH_ACQUISITION_VIEW","ACQUISITION_PAYMENT_VIEW"]}),{acquisitions:"watch",services:false});
  assert.deepEqual(vendorTransactionsAccess({permissions:["WATCH_ACQUISITION_VIEW","ACCESSORY_ACQUISITION_VIEW","ACQUISITION_PAYMENT_VIEW"]}),{acquisitions:"inventory",services:false});
  assert.deepEqual(vendorTransactionsAccess({roles:["ADMIN"],permissions:[]}),{acquisitions:"all",services:true});
});
