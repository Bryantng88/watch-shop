import test from "node:test";
import assert from "node:assert/strict";
import {watchConsignmentAction} from "./watch-consignment-action";
const base={productId:"watch/id",sale:"READY",stock:"IN_STOCK",consignment:"NONE",documents:[],canRead:true,canCreate:true};
test("available watch opens existing outbound flow with its product selected",()=>{
 assert.equal(watchConsignmentAction(base)?.href,"/admin/consignments/new?productId=watch%2Fid");
 for(const sale of ["SOLD","HOLD","CONSIGNED_TO"])assert.equal(watchConsignmentAction({...base,sale}),null);
 assert.equal(watchConsignmentAction({...base,stock:"OUT_OF_STOCK"}),null);
 assert.equal(watchConsignmentAction({...base,canCreate:false}),null);
});
test("live inbound, outbound and draft documents navigate to the document instead of duplicate creation",()=>{
 for(const direction of ["IN","OUT"])for(const status of ["DRAFT","ACTIVE","SOLD"]){
 const input={...base,documents:[{acquisitionId:"doc/id",consignmentDirection:direction,consignmentStatus:status}],canCreate:false};
 assert.deepEqual(watchConsignmentAction(input),{label:"Xem phiếu ký gửi",href:"/admin/consignments?id=doc%2Fid"});
 assert.equal(watchConsignmentAction({...input,canRead:false}),null);
 }
});
test("terminal history does not block a new cycle; unmatched legacy consignment never offers duplicate creation",()=>{
 for(const status of ["RETURNED","SETTLED","CANCELLED"])assert.equal(watchConsignmentAction({...base,documents:[{acquisitionId:"old",consignmentDirection:"OUT",consignmentStatus:status}]})?.label,"Gửi ký gửi đối tác");
 assert.equal(watchConsignmentAction({...base,consignment:"CONSIGNED_TO"}),null);
});
