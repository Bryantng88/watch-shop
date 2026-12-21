import {NextResponse} from "next/server";
import {prisma} from "@/server/db/client";
import {chatHttpActor,chatFailure,chatHeaders,checkChatOrigin} from "@/domains/internal-chat/server/chat-http";
import {recordChatActivity} from "@/domains/internal-chat/server/chat-presence.service";
export const runtime="nodejs";
export async function POST(request:Request) {
  try {
    checkChatOrigin(request);
    await recordChatActivity(prisma,await chatHttpActor());
    return new NextResponse(null,{status:204,headers:chatHeaders});
  } catch(error) {return chatFailure(error);}
}
