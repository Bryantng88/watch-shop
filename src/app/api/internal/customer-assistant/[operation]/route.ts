import {drainBenAccessJobs} from "@/domains/user/server/ben-access.service";
import {drainChatBenInvocations,publishChatBenReplies,assertChatBenRunAccess} from "@/domains/internal-chat/server/chat-ben.service";
import { after, NextRequest, NextResponse } from "next/server";
import { authenticateCodexWorker } from "@/domains/personal-work/server/codex/codex-config";
import { assistantWorker } from "@/domains/ai-assistant/server/service";
import { AssistantError, authenticateProductionBenWorker, customerAssistantReady } from "@/domains/ai-assistant/server/access";
export async function POST(req:NextRequest,ctx:{params:Promise<{operation:string}>}){
 if(!customerAssistantReady())return NextResponse.json({error:"Unavailable"},{status:503});
 const authenticate = process.env.BEN_CUSTOMER_ENVIRONMENT === "production" ? authenticateProductionBenWorker : authenticateCodexWorker;
 if(!authenticate(req.headers.get("authorization")))return NextResponse.json({error:"Unauthorized"},{status:401});
 try{const {operation}=await ctx.params;if(!["claim","heartbeat","lookup","finish"].includes(operation))return NextResponse.json({error:"Not found"},{status:404});const raw=await req.text();if(raw.length>64000)return NextResponse.json({error:"Too large"},{status:413});if(operation==="claim"){after(async()=>{try{await drainBenAccessJobs();}catch{console.warn("Ben access delivery deferred; durable requests remain queued.");}});await drainChatBenInvocations();}const body=JSON.parse(raw);if(operation!=="claim"&&typeof body.id==="string")await assertChatBenRunAccess(body.id);const result=await assistantWorker(operation,body);if(operation==="finish"||operation==="claim")await publishChatBenReplies();return NextResponse.json(result);}
 catch(e){return NextResponse.json({error:"Worker request rejected"},{status:e instanceof AssistantError?e.status:400});}
}
