import assert from "node:assert/strict";
import {test} from "node:test";
import type {DB} from "@/server/db/client";
import {getVendorTechnicalInsights} from "./vendor-technical-insights.service";
import {technicalInsightQuery} from "../shared/vendor-technical-insights";
test("technical cost reads require scoped service financial access before any database read",async()=>{
 const db={vendor:{findUnique:async()=>{throw Error("Must not read");}}} as unknown as DB;
 await assert.rejects(getVendorTechnicalInsights("v",{},null,db),/Không có quyền/);
 await assert.rejects(getVendorTechnicalInsights("v",{},{acquisitions:"all",services:false},db),/Không có quyền/);
});
test("role and validated filters fence the insight source",async()=>{
 const db={vendor:{findUnique:async()=>({role:"SUPPLIER",businessRoles:["TRADE"]})},$queryRaw:async()=>{throw Error("Must not read prices");}} as unknown as DB;
 await assert.rejects(getVendorTechnicalInsights("v",{},{acquisitions:"none",services:true},db),/không có vai trò/);
 for(const input of [{period:"99"},{page:0},{group:"SC:bad' OR true"},{currency:"mixed"},{group:"SC:x",extra:true}])assert.equal(technicalInsightQuery.safeParse(input).success,false);
 assert.deepEqual(technicalInsightQuery.parse({}),{period:"12",page:1,currency:"VND"});
});
