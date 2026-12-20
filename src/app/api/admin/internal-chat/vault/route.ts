import {NextRequest,NextResponse} from "next/server";
import {z} from "zod";
import {personalVaultOverview,uploadPersonalVaultFile} from "@/domains/internal-chat/server/personal-vault.service";
import {boundedChatBody,chatFailure,chatHeaders,chatHttpActor,checkChatOrigin} from "@/domains/internal-chat/server/chat-http";
export const runtime="nodejs";
export async function GET(request:NextRequest){try{
 const cursor=request.nextUrl.searchParams.get("cursor");
 return NextResponse.json(await personalVaultOverview(await chatHttpActor(),cursor?z.string().uuid().parse(cursor):undefined),{headers:chatHeaders});
}catch(error){return chatFailure(error);}}
export async function POST(request:NextRequest){try{
 checkChatOrigin(request);
 const actor=await chatHttpActor(),bytes=await boundedChatBody(request,11*1024*1024);
 const form=await new Response(bytes,{headers:{"content-type":request.headers.get("content-type")||""}}).formData();
 const file=form.get("file"),id=z.string().uuid().parse(form.get("uploadId"));
 if(!(file instanceof File))return NextResponse.json({error:"Chọn ảnh hoặc tệp."},{status:400,headers:chatHeaders});
 return NextResponse.json(await uploadPersonalVaultFile(actor,{id,name:file.name,mimeType:file.type,bytes:new Uint8Array(await file.arrayBuffer())}),{headers:chatHeaders});
}catch(error){return chatFailure(error);}}
