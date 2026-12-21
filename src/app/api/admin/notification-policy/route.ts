import {NextResponse} from "next/server";
import {z} from "zod";
import {getCurrentUser} from "@/server/auth/getCurrentUser";
import {archiveNotifications,policyConsole,saveEventPolicy,NotificationPolicyError} from "@/domains/notification/server/policy.service";
import {assertNotificationOrigin,notificationPolicyFailure} from "@/domains/notification/server/policy-http";
const command=z.object({action:z.enum(["save","archive"]),input:z.unknown()}).strict();
export async function GET(){const user=await getCurrentUser();if(!user)return NextResponse.json({message:"Unauthorized"},{status:401});try{return NextResponse.json(await policyConsole(user.id),{headers:{"Cache-Control":"private, no-store"}});}catch(error){return notificationPolicyFailure(error);}}
export async function POST(request:Request){try{assertNotificationOrigin(request);const user=await getCurrentUser();if(!user)return NextResponse.json({message:"Unauthorized"},{status:401});const parsed=command.safeParse(await request.json().catch(()=>null));if(!parsed.success)throw new NotificationPolicyError("Thao tác chưa hợp lệ.");const body=parsed.data;return NextResponse.json(body.action==="save"?await saveEventPolicy(user.id,body.input):await archiveNotifications(user.id,body.input),{headers:{"Cache-Control":"no-store"}});}catch(error){return notificationPolicyFailure(error);}}
