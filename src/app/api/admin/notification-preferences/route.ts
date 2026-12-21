import {NextResponse} from "next/server";
import {getCurrentUser} from "@/server/auth/getCurrentUser";
import {notificationPreferences,savePreference} from "@/domains/notification/server/policy.service";
import {assertNotificationOrigin,notificationPolicyFailure} from "@/domains/notification/server/policy-http";
import {inboxUnreadCount} from "@/domains/notification/server/inbox.service";
export async function GET(){const user=await getCurrentUser();if(!user)return NextResponse.json({message:"Unauthorized"},{status:401});try{return NextResponse.json(await notificationPreferences(user.id),{headers:{"Cache-Control":"private, no-store"}});}catch(error){return notificationPolicyFailure(error);}}
export async function POST(request:Request){try{assertNotificationOrigin(request);const user=await getCurrentUser();if(!user)return NextResponse.json({message:"Unauthorized"},{status:401});await savePreference(user.id,await request.json().catch(()=>null));return NextResponse.json({...await notificationPreferences(user.id),unreadCount:await inboxUnreadCount(user.id)},{headers:{"Cache-Control":"no-store"}});}catch(error){return notificationPolicyFailure(error);}}
