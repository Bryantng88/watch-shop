import {NextResponse} from "next/server";
import {requirePermissionApi} from "@/server/auth/requirePermissionApi";
import {systemHealthOverview,markSystemHealthRead} from "@/domains/system/server/system-health.service";
export async function GET(request:Request){
 const user=await requirePermissionApi("SYSTEM_JOB_VIEW");if(user instanceof NextResponse)return user;
 const params=new URL(request.url).searchParams,offset=Number(params.get("offset")||0),q=(params.get("q")||"").trim(),service=params.get("service")||"all",view=params.get("view")||"all";
 if(q.length>200||!["all","website","jobs","connections","system"].includes(service)||!["all","open","resolved"].includes(view))return NextResponse.json({message:"Bộ lọc tình trạng hệ thống không hợp lệ."},{status:400});
 if(!Number.isSafeInteger(offset)||offset<0)return NextResponse.json({message:"Mốc tải thêm không hợp lệ."},{status:400});
 try{const data=await systemHealthOverview(user,offset,40,{q,service,view});return NextResponse.json(params.get("summary")==="1"?{userId:user.id,activeCount:data.activeCount,unreadCount:data.unreadCount}:{...data,userId:user.id},{headers:{"Cache-Control":"private, no-store"}});}
 catch{return NextResponse.json({message:"Chưa tải được tình trạng hệ thống."},{status:500,headers:{"Cache-Control":"no-store"}});}
}

export async function POST(request:Request){
 const user=await requirePermissionApi("SYSTEM_JOB_VIEW");if(user instanceof NextResponse)return user;
 const body=await request.json().catch(()=>null),before=typeof body?.readThrough==="string"?new Date(body.readThrough):null;
 if(!before||!Number.isFinite(before.getTime())||before.getTime()<0||before.getTime()>Date.now()+5000)return NextResponse.json({message:"Mốc đánh dấu đã xem không hợp lệ."},{status:400});
 try{return NextResponse.json(await markSystemHealthRead(user,before),{headers:{"Cache-Control":"private, no-store"}});}
 catch{return NextResponse.json({message:"Chưa đánh dấu đã xem được. Vui lòng thử lại."},{status:500,headers:{"Cache-Control":"no-store"}});}
}
