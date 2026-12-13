import { measureInteraction } from "@/server/observability/interaction-timing";
import { NextResponse } from "next/server";
import { requirePermission } from "@/server/auth/requirePermission";
import { PERMISSIONS } from "@/constants/permissions";
import { workUpdateReceipts } from "@/domains/personal-work/server/work-update-views.service";

export async function POST(request:Request) {
  // This endpoint can record a view. Keep same-origin protection as well as auth.
  const origin=request.headers.get("origin");
  const host=request.headers.get("host") || new URL(request.url).host;
  try {if(!origin || new URL(origin).host!==host || request.headers.get("sec-fetch-site")==="cross-site")return new NextResponse(null,{status:403});}
  catch{return new NextResponse(null,{status:403});}
  const user=await requirePermission(PERMISSIONS.TASK_VIEW);
  const reader=request.body?.getReader();
  if(!reader)return new NextResponse(null,{status:400});
  let text="",size=0; const decoder=new TextDecoder();
  try {
    for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>12000){await reader.cancel();return new NextResponse(null,{status:413});}text+=decoder.decode(part.value,{stream:true});}
    text+=decoder.decode();
    const input=JSON.parse(text);
    if(!input || typeof input!=="object" || input.markViewed!==undefined && typeof input.markViewed!=="boolean")return new NextResponse(null,{status:400});
    const receipts=await measureInteraction("personal-work.receipts",()=>workUpdateReceipts(input,user));
    return NextResponse.json({receipts},{headers:{"Cache-Control":"private, no-store"}});
  } catch(error) {
    const status=error instanceof SyntaxError?400:error&&typeof error==="object"&&"status" in error&&[400,403,404].includes(Number(error.status))?Number(error.status):500;
    if(status===500)console.error("[personal-work.receipts] request failed");
    return NextResponse.json({message:"Chưa tải được trạng thái xem."},{status,headers:{"Cache-Control":"no-store"}});
  } finally {reader.releaseLock();}
}
