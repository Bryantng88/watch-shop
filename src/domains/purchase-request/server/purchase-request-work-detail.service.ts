import { prisma, type DB } from "@/server/db/client";
export async function getPurchaseRequestWorkDetail(id: string, db: DB = prisma) {
  const row = await db.purchaseRequest.findUnique({where:{id},select:{id:true,reference:true,status:true,outcome:true,completionReason:true,customerName:true,phone:true,customerEmail:true,customerNote:true,contactPreference:true,contactHandle:true,address:true,city:true,district:true,ward:true,followUpAt:true,emailVerificationStatus:true,orderId:true,items:{orderBy:{createdAt:"asc"},select:{id:true,productId:true,titleSnapshot:true,listPriceSnapshot:true,decision:true}},activities:{orderBy:{createdAt:"desc"},take:30,select:{id:true,type:true,note:true,createdAt:true}}}});
  if(!row)return null;
  return {...row,followUpAt:row.followUpAt?.toISOString()??null,items:row.items.map(item=>({...item,listPriceSnapshot:Number(item.listPriceSnapshot)})),activities:row.activities.map(item=>({...item,createdAt:item.createdAt.toISOString()}))};
}
