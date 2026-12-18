import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { readChatFile, removeChatFile } from "@/domains/internal-chat/server/chat-files.service";
import { chatFailure, chatHeaders, chatHttpActor, checkChatOrigin } from "@/domains/internal-chat/server/chat-http";
export const runtime="nodejs";
export async function GET(request:NextRequest,{params}:{params:Promise<{id:string}>}){try{
  const actor=await chatHttpActor(),id=z.string().uuid().parse((await params).id),{row,stored}=await readChatFile(id,actor),inline=request.nextUrl.searchParams.get("inline")==="1"&&["image/jpeg","image/png","image/webp"].includes(row.mimeType);
  return new NextResponse(new Uint8Array(stored.bytes),{headers:{...chatHeaders,"Content-Type":row.mimeType,"X-Content-Type-Options":"nosniff","Content-Security-Policy":"default-src 'none'; sandbox","Content-Disposition":`${inline?"inline":"attachment"}; filename*=UTF-8''${encodeURIComponent(row.name)}`}});
}catch(error){return chatFailure(error);}}
export async function DELETE(request:NextRequest,{params}:{params:Promise<{id:string}>}){try{checkChatOrigin(request);return NextResponse.json(await removeChatFile(z.string().uuid().parse((await params).id),await chatHttpActor()),{headers:chatHeaders});}catch(error){return chatFailure(error);}}
