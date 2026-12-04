import { prisma } from "../src/server/db/client";
import { ensurePurchaseRequestWork } from "../src/domains/personal-work/server/purchase-request-work.service";
const apply=process.argv.includes("--apply");
async function main(){
 const admins=await prisma.user.findMany({where:{isActive:true,roles:{some:{name:"SALE_ADMIN"}}},select:{id:true},take:2});
 if(admins.length!==1)throw Error("Backfill yêu cầu đúng một SALE_ADMIN đang hoạt động; chưa thay đổi dữ liệu.");
 let cursor:string|undefined,created=0,existing=0,total=0;
 do{const rows=await prisma.purchaseRequest.findMany({where:{status:{in:["WAITING","PROCESSING"]},orderId:null},select:{id:true},orderBy:{id:"asc"},take:100,...(cursor?{cursor:{id:cursor},skip:1}:{})});if(!rows.length)break;
 for(const row of rows){total++;if(apply){const result=await ensurePurchaseRequestWork(row.id);result.created?created++:existing++;}}
 cursor=rows.length===100?rows.at(-1)!.id:undefined;
 }while(cursor);
 console.log(JSON.stringify({mode:apply?"APPLY":"DRY_RUN",openRequests:total,created,existing,preservedHistory:true}));
}
main().catch(error=>{console.error(error instanceof Error?error.message:"Backfill thất bại");process.exitCode=1}).finally(()=>prisma.$disconnect());
