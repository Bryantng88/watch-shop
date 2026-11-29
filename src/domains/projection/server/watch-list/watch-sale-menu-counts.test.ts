import assert from "node:assert/strict";
import { test } from "node:test";
import type { Prisma } from "@prisma/client";
import type { DB } from "@/server/db/client";
import { getWatchSaleMenuCounts } from "./watch-list-projection.query";

test("sale facets ignore their own selection/pagination, retain segment/search and use the full projection",async()=>{
  const queries:Prisma.Sql[]=[];
  const db={$queryRaw:async(sql:Prisma.Sql)=>{queries.push(sql);return [{all:BigInt(120),ready:BigInt(90),hold:BigInt(0),sold:BigInt(20),consigned:BigInt(10)}];}} as unknown as DB;
  const scope={audienceSegment:"WOMEN" as const,q:"Omega",meta:"lite" as const};
  const result=await getWatchSaleMenuCounts(db,{...scope,saleStatus:"HOLD",saleStage:"HOLD",view:"hold",page:99,pageSize:1});
  assert.deepEqual(result,{all:120,ready:90,hold:0,sold:20,consigned:10});
  await getWatchSaleMenuCounts(db,{...scope,page:1,pageSize:100});
  assert.equal(queries[0].sql,queries[1].sql);
  assert.deepEqual(queries[0].values,queries[1].values);
  assert.ok(queries[0].values.includes("WOMEN"));
  assert.ok(queries[0].values.some(value=>String(value).toLowerCase().includes("omega")));
  assert.ok(!/LIMIT|OFFSET/.test(queries[0].sql));
  assert.match(queries[0].sql,/CONSIGNED_TO/);
  assert.match(queries[0].sql,/FILTER/);
});

test("an empty projection returns real zero counts",async()=>{
  const db={$queryRaw:async()=>[]} as unknown as DB;
  assert.deepEqual(await getWatchSaleMenuCounts(db,{}),{all:0,ready:0,hold:0,sold:0,consigned:0});
});
