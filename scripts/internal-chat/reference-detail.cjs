/* eslint-disable @typescript-eslint/no-require-imports -- Standalone authorization regression check. */
const {build}=require("esbuild"),path=require("node:path"),vm=require("node:vm"),assert=require("node:assert/strict");
(async()=>{
 const root=path.resolve(__dirname,"../..");
 const code=await build({entryPoints:[path.join(root,"src/domains/internal-chat/server/chat-reference-detail.service.ts")],bundle:true,platform:"node",format:"cjs",write:false,plugins:[{name:"work-access-port",setup(b){b.onResolve({filter:/personal-work\.service$/},()=>({path:"work-access",namespace:"test"}));b.onLoad({filter:/.*/,namespace:"test"},()=>({contents:'export async function assertPersonalWorkAccess(id){if(id==="private")throw new Error("denied");}',loader:"js"}));}}]});
 const port={exports:{}};vm.runInNewContext(code.outputFiles[0].text,{module:port,exports:port.exports,require,Intl,Date,Number});
 const read=port.exports.chatReferenceDetail;
 let detailReads=0;
 const db={mediaBinding:{findMany:async()=>[{id:"binding",mediaObject:{originalFileName:"work.webp"}}]},user:{findFirst:async()=>({id:"staff"})},product:{findUnique:async({select})=>{
   if(select.title)return {id:"watch",title:"Seiko",watch:{id:"watch"}};
   detailReads++;return {sku:"S-1",status:"AVAILABLE",primaryImageUrl:null,productImage:[{fileKey:"watch/image.webp"}],brand:{name:"Seiko"},watch:{saleStage:"READY",serviceStage:"DONE",stockStage:"IN_STOCK",watchPrice:{salePrice:4800000,listPrice:5000000,costPrice:123},watchSpecV2:{model:"Tank",movementType:"QUARTZ",caseSizeMM:28,referenceNumber:"7430"}}};
 }},order:{findUnique:async({select})=>!select.status?{id:"order",refNo:"DH-1"}:(detailReads++,{status:"PAID",paymentStatus:"PAID",customerName:"Khách",createdAt:new Date(),subtotal:100,orderItem:[{title:"Seiko",quantity:1,unitPriceAgreed:100,img:"order/image.webp"}]})},taskItem:{findUnique:async({select})=>select.title?{title:"Công việc"}:(detailReads++,{personalWorkNumber:1,status:"TODO",dueAt:null,progressPercent:0,assignedToUser:null,checklists:[]})},serviceRequest:{findUnique:async({select})=>!select.status?{id:"service",refNo:"SR-1"}:(detailReads++,{status:"DIAGNOSING",product:{title:"Seiko"},serviceCatalog:{name:"Kiểm tra"},technicalIssue:[{summary:"Kiểm tra máy",executionStatus:"OPEN"}]})}};
 for(const [type,permission]of [["WATCH","PRODUCT_VIEW"],["ORDER","ORDER_VIEW"],["WORK","TASK_VIEW"],["SERVICE","SERVICE_VIEW"]]){
   const before=detailReads;
   await assert.rejects(read(db,{type,id:"item"},{id:"staff",roles:[],permissions:[]}),/không khả dụng/);
   assert.equal(detailReads,before,"denied business access never loads detail");
   const result=await read(db,{type,id:"item"},{id:"staff",roles:[],permissions:[permission]});
   if(type==="ORDER")assert.equal(result.items[0].imageUrl,"/api/media/sign?key=order%2Fimage.webp");if(type==="WORK")assert.equal(result.images[0].url,"/api/admin/personal-work/images/binding");if(type==="WATCH")assert.equal(result.imageUrl,"/api/media/sign?key=watch%2Fimage.webp");
   assert.ok(result.reference.available);assert.ok(result.facts.length>0);
   assert.ok(!JSON.stringify(result).includes('costPrice'),"cost and minimum prices never cross the boundary");
   if(type==="WATCH"){assert.equal(result.amount.value,"4.800.000 ₫");assert.ok(result.sections.some(section=>section.facts.some(f=>f.label==="Reference"&&f.value==="7430")));}
 }
 await assert.rejects(read(db,{type:"WORK",id:"private"},{id:"staff",roles:[],permissions:["TASK_VIEW"]}),/không khả dụng/);
 await assert.rejects(read({...db,user:{findFirst:async()=>null}},{type:"WATCH",id:"item"},{id:"inactive",roles:["ADMIN"],permissions:[]}),/nhân sự/);
 console.log("PASS mobile reference projections: all four permission guards, private task denial, inactive staff denial, compact DTOs");
})().catch(error=>{console.error(error);process.exitCode=1;});
