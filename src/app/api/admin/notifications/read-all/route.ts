import {NextResponse} from "next/server";
import {getCurrentUser} from "@/server/auth/getCurrentUser";
import {readAllInbox} from "@/domains/notification/server/inbox.service";
export async function POST(){const user=await getCurrentUser();if(!user)return NextResponse.json({message:"Unauthorized"},{status:401});try{return NextResponse.json(await readAllInbox(user.id),{headers:{"Cache-Control":"no-store"}});}catch{return NextResponse.json({message:"Chưa đánh dấu đã đọc được. Vui lòng thử lại."},{status:500});}}
