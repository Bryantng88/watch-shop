import {NextResponse} from "next/server";
import {getCurrentUser} from "@/server/auth/getCurrentUser";
import {InboxError,setInboxRead} from "@/domains/notification/server/inbox.service";
export async function POST(req:Request){
 const user=await getCurrentUser();if(!user)return NextResponse.json({message:"Unauthorized"},{status:401});
 const body=await req.json().catch(()=>null);
 if(!body||typeof body.id!=="string"||!/^[-\w]{1,160}$/.test(body.id)||body.isRead!==undefined&&typeof body.isRead!=="boolean")return NextResponse.json({message:"Thông báo hoặc trạng thái không hợp lệ."},{status:400});
 try{return NextResponse.json(await setInboxRead(user.id,body.id,body.isRead??true),{headers:{"Cache-Control":"no-store"}});}
 catch(error){return NextResponse.json({message:error instanceof InboxError?error.message:"Chưa lưu được trạng thái đọc."},{status:error instanceof InboxError?error.status:500});}
}
