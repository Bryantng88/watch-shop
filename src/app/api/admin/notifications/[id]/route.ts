import {NextResponse} from "next/server";
import {getCurrentUser} from "@/server/auth/getCurrentUser";
import {InboxError,inboxDetail} from "@/domains/notification/server/inbox.service";
export async function GET(_req:Request,context:{params:Promise<{id:string}>}){
 const user=await getCurrentUser();if(!user)return NextResponse.json({message:"Unauthorized"},{status:401});
 try{const {id}=await context.params;if(!/^[-\w]{1,160}$/.test(id))throw new InboxError("Mã thông báo không hợp lệ.");return NextResponse.json(await inboxDetail(user,id),{headers:{"Cache-Control":"private, no-store"}});}
 catch(error){return NextResponse.json({message:error instanceof InboxError?error.message:"Chưa tải được chi tiết thông báo."},{status:error instanceof InboxError?error.status:500});}
}
