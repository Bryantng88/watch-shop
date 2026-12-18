import assert from "node:assert/strict";
import {test} from "node:test";
import {workRowObject,workRowPresentation} from "./work-row-presentation";
import {watchShopWorkKind} from "./watchshop-work-kinds";
const media={mediaWork:true,mediaWatchCount:12,workKind:watchShopWorkKind("WATCHSHOP_MEDIA")};
test("media daily work displays actual watch count without replacing a custom batch name",()=>{
 for(const title of ["Xử lý media","Xử lý media · 09/12/2026","Xử lý media - 2026-12-09"]){assert.equal(workRowPresentation({...media,title}).title,"Xử lý 12 đồng hồ");}
 assert.equal(workRowPresentation({...media,title:"Xử lý media - Đợt chụp mới"}).title,"Đợt chụp mới");
 assert.equal(workRowPresentation({...media,title:"Đợt chụp mới"}).title,"Đợt chụp mới");
 assert.equal(workRowPresentation({...media,title:"Xử lý media",mediaWatchCount:undefined}).title,"Xử lý media");
 assert.equal(workRowPresentation({...media,title:"Xử lý media",mediaWatchCount:0}).watchCount,undefined);
});
test("only strips an actual kind prefix with a separator and preserves full custom labels",()=>{
 const workKind=watchShopWorkKind("WATCHSHOP_ORDER");
 assert.equal(workRowPresentation({title:"Xử lý đơn hàng · Gửi hàng",workKind}).title,"Gửi hàng");
 assert.equal(workRowPresentation({title:"Xử lý đơn hàngABC",workKind}).title,"Xử lý đơn hàngABC");
 assert.equal(workRowPresentation({title:"Gửi hàng",workKind}).kind,"Đơn hàng");
});

test("batch work never borrows the first watch as its identity",()=>{
 const watch={type:"WATCH" as const,id:"watch",label:"Watch",secondary:null,imageUrl:"/watch.jpg",href:"/watch"};
 assert.equal(workRowObject({mediaWork:true,targets:[watch]}),undefined);
 assert.equal(workRowObject({mediaWork:true,targets:[watch,{...watch,id:"second"}]}),undefined);
 assert.equal(workRowObject({targets:[watch,{...watch,id:"second"}]}),undefined);
 assert.equal(workRowObject({targets:[]}),undefined);
 assert.equal(workRowObject({targets:[watch]}),watch);
});
