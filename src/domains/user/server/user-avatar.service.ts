import {randomUUID} from "node:crypto";
import sharp from "sharp";
import {prisma} from "@/server/db/client";
import {mediaStorage} from "@/domains/media/storage";
import {avatarKey,avatarUrl,managedAvatarKey,USER_AVATAR_MAX_BYTES,USER_AVATAR_TYPES,UserAvatarError} from "../shared/user-avatar";
type Actor={roles:string[]};
export function assertAvatarAdmin(actor:Actor){if(!actor.roles.includes("ADMIN"))throw new UserAvatarError("Chỉ Admin được thay ảnh đại diện của người dùng.",403);}
export async function stageUserAvatar(userId:string,actor:Actor,input:{bytes:Uint8Array;mimeType:string}){
 assertAvatarAdmin(actor);
 if(!/^[\w-]{1,100}$/.test(userId))throw new UserAvatarError("Người dùng không hợp lệ.");
 if(!await prisma.user.findUnique({where:{id:userId},select:{id:true}}))throw new UserAvatarError("Không tìm thấy người dùng.",404);
 if(!input.bytes.length||input.bytes.length>USER_AVATAR_MAX_BYTES)throw new UserAvatarError("Ảnh đại diện tối đa 5 MB.",413);
 if(!(USER_AVATAR_TYPES as readonly string[]).includes(input.mimeType))throw new UserAvatarError("Chọn ảnh JPG, PNG hoặc WebP.");
 let bytes:Buffer;
 try{const image=sharp(input.bytes,{limitInputPixels:16_000_000,animated:false}),metadata=await image.metadata();
  if(!["jpeg","png","webp"].includes(metadata.format||"")||(metadata.pages||1)>1)throw new Error("Unsupported image");
  bytes=await image.rotate().resize(512,512,{fit:"cover"}).webp({quality:85}).toBuffer();
 }catch{throw new UserAvatarError("Không đọc được ảnh. Chọn ảnh JPG, PNG hoặc WebP hợp lệ.");}
 const key=avatarKey(userId,randomUUID());await mediaStorage.write({key,bytes,contentType:"image/webp",cacheControl:"public, max-age=31536000, immutable"});
 // Uploading stages bytes only: canceling the editor must not change the account.
 return {avatarUrl:avatarUrl(key)};
}
export async function userAvatarChange(userId:string,value:unknown,actor:Actor){
 assertAvatarAdmin(actor);
 if(value!==null&&typeof value!=="string")throw new UserAvatarError("Ảnh đại diện không hợp lệ.");
 const current=await prisma.user.findUniqueOrThrow({where:{id:userId},select:{avatarUrl:true}});
 if(value===current.avatarUrl)return {};
 if(value===null||value==="")return {avatarUrl:null};
 const key=managedAvatarKey(value,userId),stored=await mediaStorage.stat(key);
 if(!stored||stored.contentType!=="image/webp")throw new UserAvatarError("Ảnh tải lên không còn khả dụng. Vui lòng chọn lại ảnh.");
 return {avatarUrl:avatarUrl(key)};
}
