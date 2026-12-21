import {NextResponse} from "next/server";
import {getCurrentUser} from "@/server/auth/getCurrentUser";
import {InboxError,inboxUnreadCount,inboxCounts,listInbox} from "@/domains/notification/server/inbox.service";
export async function GET(req:Request){
 const user=await getCurrentUser();if(!user)return NextResponse.json({message:"Unauthorized"},{status:401});
 try{const params=new URL(req.url).searchParams;const data=params.get("summary")==="1"?{userId:user.id,unreadCount:await inboxUnreadCount(user.id,params.get("channel")||"all")}:params.get("counts")==="1"?await inboxCounts(user,params):await listInbox(user,params);return NextResponse.json(params.get("channel")==="system"?{...data,userId:user.id}:data,{headers:{"Cache-Control":"private, no-store"}});}
 catch(error){return NextResponse.json({message:error instanceof InboxError?error.message:"Chưa tải được thông báo. Vui lòng thử lại."},{status:error instanceof InboxError?error.status:500,headers:{"Cache-Control":"no-store"}});}
}
