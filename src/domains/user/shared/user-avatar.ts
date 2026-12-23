export const USER_AVATAR_MAX_BYTES=5*1024*1024;
export const USER_AVATAR_TYPES=["image/jpeg","image/png","image/webp"] as const;
export const USER_AVATAR_ACCEPT=USER_AVATAR_TYPES.join(",");
export class UserAvatarError extends Error{constructor(message:string,public status=400){super(message);}}
export function avatarKey(userId:string,fileId:string){if(!/^[\w-]{1,100}$/.test(userId)||!/^[0-9a-f-]{36}$/i.test(fileId))throw new UserAvatarError("Người dùng hoặc ảnh không hợp lệ.");return `avatars/users/${userId}/${fileId}.webp`;}
export function avatarUrl(key:string){return `/api/media/sign?key=${encodeURIComponent(key)}`;}
export function managedAvatarKey(value:unknown,userId:string){
 if(typeof value!=="string"||value.length>600||!value.startsWith("/")||value.startsWith("//"))throw new UserAvatarError("Ảnh đại diện không hợp lệ.");
 let url:URL;try{url=new URL(value,"https://avatar.internal");}catch{throw new UserAvatarError("Ảnh đại diện không hợp lệ.");}
 const key=url.searchParams.get("key")||"",prefix=`avatars/users/${userId}/`;
 if(url.origin!=="https://avatar.internal"||url.pathname!=="/api/media/sign"||url.hash||url.searchParams.size!==1||!key.startsWith(prefix)||!/^[0-9a-f-]{36}\.webp$/i.test(key.slice(prefix.length)))throw new UserAvatarError("Chọn ảnh đã tải lên cho người dùng này.");
 return key;
}
