import assert from "node:assert/strict";
import test from "node:test";
import {mediaWorkPresentation,legacyMediaWorkType} from "./media-work-policy";
import {mergePersonalCategories} from "../server/personal-work-categories.service";
import {hydratePersonalWorkObjects} from "../server/personal-work-objects";
import type {PersonalWorkItem} from "./personal-work.types";
import type {DB} from "@/server/db/client";
test("legacy Media tasks use WatchShop presentation, retaining a durable legacy type after edits",()=>{
  for(const type of [null,"PHOTOGRAPHY","IMAGE_PROCESSING","CONTENT_REVIEW","MEDIA_POST"]){
    assert.deepEqual(mediaWorkPresentation("MEDIA",type),{domain:"WATCHSHOP",mediaWork:true,workType:"GENERAL_TASK"});
    const retained=legacyMediaWorkType("MEDIA",type);
    assert.equal(mediaWorkPresentation("WATCHSHOP",retained).mediaWork,true);
  }
  assert.deepEqual(mediaWorkPresentation("WATCHSHOP","GENERAL_TASK"),{domain:"WATCHSHOP",mediaWork:false,workType:"GENERAL_TASK"});
  assert.equal(mediaWorkPresentation("MEDIA","EVENT").workType,"EVENT");
});
test("existing Media work opens processing with the authorized source product ID, keeping IDs/history/schedule",async()=>{
  const item={id:"cv53",title:"chụp hình sp",mediaWork:true,dueAt:null,activities:[{id:"history"}],targets:[{type:"WATCH",id:"w1",label:"Watch",secondary:null,href:"/untrusted"}],checklist:[]} as unknown as PersonalWorkItem;
  const db={user:{findFirst:async()=>({roles:[{name:"ADMIN",permissions:[]}]})},watch:{findMany:async()=>[{id:"w1",productId:"product1",product:{title:"Watch",sku:"SKU",primaryImageUrl:null,productImage:[]}}]}} as unknown as DB;
  const [result]=await hydratePersonalWorkObjects(db,"u1",[item]);
  assert.equal(result.id,item.id);assert.deepEqual(result.activities,item.activities);assert.equal(result.dueAt,item.dueAt);
  assert.equal(result.targets[0].href,"/admin/watches/product1/edit?mode=media&focus=image");
  assert.equal(item.targets[0].href,"/untrusted","read adapter does not rewrite stored records");
});
test("Media is retired from category choices, with WatchShop still available",()=>{
  const categories=mergePersonalCategories([{key:"MEDIA",label:"Media",color:"#123456"}]);
  assert.equal(categories.some(category=>category.key==="MEDIA"),false);
  assert.ok(categories.some(category=>category.key==="WATCHSHOP"));
});
test("Media links are not exposed without product read permission",async()=>{
  const item={id:"cv54",mediaWork:true,targets:[{type:"WATCH",id:"w1",href:"/admin/watches/private/edit?mode=media"}],checklist:[]} as unknown as PersonalWorkItem;
  const db={user:{findFirst:async()=>({roles:[]})}} as unknown as DB;
  const [result]=await hydratePersonalWorkObjects(db,"u2",[item]);
  assert.equal(result.targets[0].href,"#");
});
test("retired Media creation is blocked at the command boundary before any database work",async()=>{
  const {createPersonalWorkItem}=await import("../server/personal-work.service");
  const db={} as DB;
  await assert.rejects(createPersonalWorkItem({title:"Chụp ảnh",domain:"MEDIA"},{userId:"u1"},db),/Xử lý Media/);
});
