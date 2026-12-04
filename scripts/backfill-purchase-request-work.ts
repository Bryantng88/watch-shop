import { prisma } from "../src/server/db/client";
import { ensurePurchaseRequestWork } from "../src/domains/personal-work/server/purchase-request-work.service";
const apply=process.argv.includes("--apply"),production=process.argv.includes("--production");
function assertBackfillTarget(){
 const db=new URL(process.env.DATABASE_URL||"http://invalid"),app=new URL(process.env.APP_URL||"http://invalid");
 if(production){
  if(!["admin.vinticwatches.vn","vinticwatches.vn"].includes(app.hostname)||/staging/i.test(db.hostname+db.pathname))throw Error("Production backfill target guard failed; no data changed.");
 }else if(apply&&!((db.hostname==="watch-shop-staging-db"&&db.pathname==="/watch_shop_storefront_staging")||(["127.0.0.1","localhost","[::1]"].includes(db.hostname)&&db.pathname==="/purchase_work_test"))){
  throw Error("Production apply requires the explicit --production release step; no data changed.");
 }
}
async function main(){
 assertBackfillTarget();
 const admins=await prisma.user.findMany({where:{isActive:true,roles:{some:{name:"SALE_ADMIN"}}},select:{id:true},take:2});
 if(admins.length!==1)throw Error("Backfill yêu cầu đúng một SALE_ADMIN đang hoạt động; chưa thay đổi dữ liệu.");
 let cursor:string|undefined,created=0,existing=0,total=0,closedDuringBackfill=0;
 do{const rows=await prisma.purchaseRequest.findMany({where:{status:{in:["WAITING","PROCESSING"]},orderId:null},select:{id:true},orderBy:{id:"asc"},take:100,...(cursor?{cursor:{id:cursor},skip:1}:{})});if(!rows.length)break;
 for(const row of rows){total++;if(apply){try{const result=await ensurePurchaseRequestWork(row.id);result.created?created++:existing++;}catch(error){if(error&&typeof error==="object"&&"code" in error&&error.code==="PURCHASE_REQUEST_TERMINAL")closedDuringBackfill++;else throw error;}}}
 cursor=rows.length===100?rows.at(-1)!.id:undefined;
 }while(cursor);
 console.log(JSON.stringify({mode:apply?"APPLY":"DRY_RUN",openRequests:total,created,existing,closedDuringBackfill,preservedHistory:true}));
}
main().catch(error=>{console.error(error instanceof Error?error.message:"Backfill thất bại");process.exitCode=1}).finally(()=>prisma.$disconnect());
