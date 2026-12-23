import {NextResponse} from "next/server";
import {requireAnyPermissionApi} from "@/server/auth/requirePermissionApi";
import {assertAvatarAdmin,stageUserAvatar} from "@/domains/user/server/user-avatar.service";
import {userAvatarForm} from "@/domains/user/server/user-avatar-http";
import {UserAvatarError} from "@/domains/user/shared/user-avatar";
export const runtime="nodejs";
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
 const user=await requireAnyPermissionApi(["USER_UPDATE","USER_MANAGE"]);if(user instanceof Response)return user;
 try{assertAvatarAdmin(user);const{id}=await params,form=await userAvatarForm(request),file=form.get("file");if(!(file instanceof File))throw new UserAvatarError("Chọn ảnh đại diện.");
 return NextResponse.json(await stageUserAvatar(id,user,{bytes:new Uint8Array(await file.arrayBuffer()),mimeType:file.type}),{headers:{"Cache-Control":"private, no-store"}});
 }catch(error){return NextResponse.json({message:error instanceof UserAvatarError?error.message:"Chưa tải được ảnh đại diện. Vui lòng thử lại."},{status:error instanceof UserAvatarError?error.status:500,headers:{"Cache-Control":"private, no-store"}});}
}
