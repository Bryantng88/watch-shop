import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { chatId } from "@/domains/internal-chat/shared/chat-input";
import { assertChatConversation } from "@/domains/internal-chat/server/chat-access";
import { prisma } from "@/server/db/client";
import { CHAT_FILE_MAX_BYTES, uploadChatFile } from "@/domains/internal-chat/server/chat-files.service";
import { boundedChatBody, chatFailure, chatHeaders, chatHttpActor, checkChatOrigin } from "@/domains/internal-chat/server/chat-http";
export const runtime="nodejs";
export async function POST(request:NextRequest){try{
  checkChatOrigin(request);const actor=await chatHttpActor(),conversationId=chatId.parse(request.nextUrl.searchParams.get("conversationId"));
  await assertChatConversation(prisma,conversationId,actor);
  const bytes=await boundedChatBody(request,CHAT_FILE_MAX_BYTES+1024*1024),form=await new Response(bytes,{headers:{"content-type":request.headers.get("content-type")||""}}).formData(),file=form.get("file"),id=z.string().uuid().parse(form.get("uploadId"));
  if(!(file instanceof File))return NextResponse.json({error:"Chọn tệp đính kèm."},{status:400,headers:chatHeaders});
  return NextResponse.json(await uploadChatFile(conversationId,actor,{id,name:file.name,mimeType:file.type,bytes:new Uint8Array(await file.arrayBuffer())}),{headers:chatHeaders});
}catch(error){return chatFailure(error);}}
