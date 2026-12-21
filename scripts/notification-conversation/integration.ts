import assert from "node:assert/strict";
import {prisma} from "../../src/server/db/client";
import {inboxUnreadCount,listInbox,setInboxRead} from "../../src/domains/notification/server/inbox.service";
async function main(){
 const url=new URL(process.env.DATABASE_URL||"");
 assert(["127.0.0.1","localhost"].includes(url.hostname)&&["/chat_test","/notification_test"].includes(url.pathname),"Disposable local notification database required");
 const a=await prisma.user.create({data:{name:"Notification fixture A"}}),b=await prisma.user.create({data:{name:"Notification fixture B"}});
 try{
  const data={type:"technical_issue.vendor_report.submitted",title:"Kỹ thuật hoàn tất",message:"Nội dung mẫu",metadata:{route:"/admin/services/sample",requiredPermissions:["SERVICE_VIEW"]}};
  const own=await prisma.notification.create({data:{...data,userId:a.id}});
  await prisma.notification.create({data:{...data,userId:a.id,type:"INTERNAL_CHAT_MESSAGE"}});
  const foreign=await prisma.notification.create({data:{...data,userId:b.id,title:"Other owner only"}});
  const actor={id:a.id,roles:[],permissions:["SERVICE_VIEW"]};
  let page=await listInbox(actor,new URLSearchParams("channel=system&order=created"));assert.equal(page.items.length,1);assert.equal(page.items[0].id,own.id);assert.equal(page.unreadCount,1);
  await assert.rejects(setInboxRead(b.id,own.id,true),/Không tìm thấy/);
  const result=await setInboxRead(a.id,own.id,true);assert.equal(result.unreadCount,1);assert.equal(await inboxUnreadCount(a.id,"system"),0);assert.equal((await prisma.notification.findUniqueOrThrow({where:{id:own.id}})).isRead,true);
  page=await listInbox(actor,new URLSearchParams("channel=system&view=unread"));assert.equal(page.items.length,0);
  await assert.rejects(listInbox(actor,new URLSearchParams("channel=system&cursor="+foreign.id)),/Mốc tải thêm/);
  console.log("PASS PostgreSQL per-user system feed, chat exclusion, shared read row/counts and cross-user mutation/cursor isolation");
 }finally{await prisma.user.deleteMany({where:{id:{in:[a.id,b.id]}}});}
}
main().catch(error=>{console.error(error);process.exitCode=1;}).finally(()=>prisma.$disconnect());
