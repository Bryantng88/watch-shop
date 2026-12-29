import assert from "node:assert/strict";
import test from "node:test";
import { benWatchSearch, benWatchHref, benWatchItem } from "./ben-watch-lookup";
import type { WatchRow } from "../ui/list/types";
test("Ben lookup bounds input and defaults to all segments/statuses", () => {
  assert.deepEqual(benWatchSearch({}), {q:"",page:1,segment:"ALL",status:"ALL"});
  assert.deepEqual(benWatchSearch({q:["  NHAT-PN281126-000001 ","ignore"],page:"2",segment:"WOMEN",status:"SOLD"}),{q:"NHAT-PN281126-000001",page:2,segment:"WOMEN",status:"SOLD"});
  for (const page of ["-3","abc","1.1","Infinity"]) assert.equal(benWatchSearch({page}).page,1);
  assert.equal(benWatchSearch({q:"x".repeat(999),page:"99999999",status:"evil",segment:"evil"}).q.length,120);
  assert.equal(benWatchSearch({page:"99999999"}).page,10000);
});
test("unsold quick filter round-trips independently from ready and held stock",()=>{const input=benWatchSearch({status:"UNSOLD",q:"Seiko",segment:"MEN"});assert.equal(input.status,"UNSOLD");assert.deepEqual(benWatchSearch(Object.fromEntries(new URL(benWatchHref(input),"https://example.invalid").searchParams)),input);});

test("filter/search/page links are encoded and preserved", () => {
  const input=benWatchSearch({q:"Seiko & xanh",page:"3",segment:"MEN",status:"HOLD"});
  const url=new URL(benWatchHref(input),"https://example.invalid");
  assert.equal(url.pathname,"/admin/ben/watches");
  assert.equal(url.searchParams.get("q"),input.q);
  assert.deepEqual(benWatchSearch(Object.fromEntries(url.searchParams)),input);
});
test("lookup DTO contains only identity, sale price and status", () => {
  const row={productId:"p",title:"Seiko · NHAT-PN281126-000001",sku:"SEI-001",imageUrl:null,salePrice:0,listPrice:123,costPrice:999999,minPrice:888888,vendorName:"private",v2Row:{saleStatus:"SOLD",saleStatusLabel:"Đã bán",costPrice:999999}} as unknown as WatchRow;
  assert.deepEqual(benWatchItem(row),{productId:"p",title:row.title,sku:"SEI-001",imageUrl:null,salePrice:0,status:"Đã bán",statusCode:"SOLD"});
  const json=JSON.stringify(benWatchItem(row));assert.ok(!json.includes("999999"));assert.ok(!json.includes("minPrice"));assert.ok(!json.includes("private"));
});
