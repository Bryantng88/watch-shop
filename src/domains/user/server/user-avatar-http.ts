import {USER_AVATAR_MAX_BYTES,UserAvatarError} from "../shared/user-avatar";
export async function userAvatarForm(request:Request){
 const origin=request.headers.get("origin"),host=request.headers.get("host")||new URL(request.url).host;
 if(request.headers.get("sec-fetch-site")==="cross-site")throw new UserAvatarError("Nguồn yêu cầu không hợp lệ.",403);
 if(origin){let foreign=true;try{const parsed=new URL(origin);foreign=!["http:","https:"].includes(parsed.protocol)||parsed.host!==host;}catch{}if(foreign)throw new UserAvatarError("Nguồn yêu cầu không hợp lệ.",403);}
 const limit=USER_AVATAR_MAX_BYTES+1024*1024;
 if(Number(request.headers.get("content-length")||0)>limit)throw new UserAvatarError("Ảnh đại diện tối đa 5 MB.",413);
 if(!request.body)throw new UserAvatarError("Chọn ảnh đại diện.");
 const reader=request.body.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{while(true){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>limit){await reader.cancel();throw new UserAvatarError("Ảnh đại diện tối đa 5 MB.",413);}chunks.push(part.value);}}finally{reader.releaseLock();}
 try{return await new Response(Buffer.concat(chunks),{headers:{"content-type":request.headers.get("content-type")||""}}).formData();}catch{throw new UserAvatarError("Dữ liệu ảnh tải lên không hợp lệ.");}
}
