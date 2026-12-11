import assert from "node:assert/strict";
import test from "node:test";
import { contactStatus } from "./contact-status";
import type { DirectoryContact } from "./contact-directory";

const row=(counts:Partial<NonNullable<DirectoryContact["transactionSummary"]>>={},count=3):DirectoryContact=>({id:"contact",name:"Mẫu",phone:null,email:null,address:null,updatedAt:"2026-12-03T00:00:00Z",orderCount:count,transactionSummary:{open:0,completed:0,cancelled:0,pending:0,partial:0,unpriced:0,review:0,draft:0,...counts}});
test("customers with both open and complete orders remain visibly unfinished",()=>{
  assert.equal(contactStatus("customers",row({open:2,completed:1})).label,"2 đơn chưa hoàn tất");
  assert.equal(contactStatus("customers",row({completed:2,cancelled:1})).label,"Đã hoàn tất");
  assert.equal(contactStatus("customers",row({cancelled:3})).label,"Đơn đã hủy");
  assert.equal(contactStatus("customers",row({},0)).label,"Chưa phát sinh");
});
test("vendor presentation distinguishes partial, unknown, draft, settled and non-payable records",()=>{
  assert.equal(contactStatus("vendors",row({pending:1,partial:1},1)).label,"Thanh toán một phần");
  assert.equal(contactStatus("vendors",row({pending:2,completed:1})).label,"2 khoản chưa thanh toán");
  assert.equal(contactStatus("vendors",row({unpriced:1,completed:2})).label,"Chưa chốt giá trị");
  assert.equal(contactStatus("vendors",row({review:1,completed:2})).label,"Cần đối chiếu");
  assert.equal(contactStatus("vendors",row({draft:1},1)).label,"1 bản nháp");
  assert.equal(contactStatus("vendors",row({completed:3})).label,"Đã tất toán");
  assert.equal(contactStatus("vendors",row({cancelled:3})).label,"Giao dịch đã hủy");
  assert.equal(contactStatus("vendors",row({},1)).label,"Chưa phát sinh thanh toán");
});
test("missing scoped data never becomes a fabricated completed/paid status",()=>{
  const restricted=row();delete restricted.orderCount;delete restricted.transactionSummary;
  assert.equal(contactStatus("vendors",restricted).label,"Chưa xác định");
  assert.equal(contactStatus("customers",restricted).tone,"slate");
});
test("directory outstanding order and payment states share blue emphasis",()=>{
  assert.equal(contactStatus("customers",row({open:2})).tone,"blue");
  for(const summary of [{pending:1},{pending:1,partial:1},{review:1},{unpriced:1}])assert.equal(contactStatus("vendors",row(summary)).tone,"blue");
});
