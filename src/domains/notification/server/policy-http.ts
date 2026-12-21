import {NextResponse} from "next/server";
import {NotificationPolicyError} from "./policy.service";
export function assertNotificationOrigin(request:Request){
 const origin=new URL(process.env.APP_URL||request.url).origin;
 if(request.headers.get("origin")!==origin||request.headers.get("sec-fetch-site")==="cross-site")throw new NotificationPolicyError("Nguồn yêu cầu không hợp lệ.",403);
}
export function notificationPolicyFailure(error:unknown){return NextResponse.json({message:error instanceof NotificationPolicyError?error.message:"Chưa lưu được cấu hình thông báo. Vui lòng thử lại."},{status:error instanceof NotificationPolicyError?error.status:500,headers:{"Cache-Control":"no-store"}});}
