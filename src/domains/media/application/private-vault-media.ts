import type {DB} from "@/server/db/client";
import {S3_BUCKET} from "@/server/s3";
import {mediaStorage} from "../storage";
export function privateVaultKey(userId:string,id:string) {
 if(!/^[\w-]{1,128}$/.test(userId)||!/^[0-9a-f-]{36}$/i.test(id))throw new Error("Invalid private media identity");
 return `media/work/personal-vault/${userId}/${id}`;
}
export async function reserveVaultMedia(db:DB,input:{id:string;userId:string;name:string;mimeType:string;size:number;checksum:string}) {
 const storageKey=privateVaultKey(input.userId,input.id);
 const object=await db.mediaObject.create({data:{id:input.id,bucket:S3_BUCKET,storageKey,originalFileName:input.name,mimeType:input.mimeType,sizeBytes:BigInt(input.size),checksum:input.checksum}});
 await db.mediaOperation.create({data:{idempotencyKey:`vault-upload:${input.id}`,mediaObjectId:object.id,type:"INGEST",destinationKey:storageKey,requestedByUserId:input.userId}});
 return object;
}
export async function writeVaultMedia(input:{id:string;userId:string;bytes:Uint8Array;mimeType:string}) {
 const key=privateVaultKey(input.userId,input.id);
 await mediaStorage.write({key,bytes:input.bytes,contentType:input.mimeType,cacheControl:"private, no-store"});
 const stored=await mediaStorage.stat(key);
 if(stored?.sizeBytes!==input.bytes.length)throw new Error("Incomplete private upload");
 return stored;
}
export async function finishVaultMedia(db:DB,id:string,etag:string|null) {
 await db.mediaObject.update({where:{id},data:{availability:"AVAILABLE",verifiedAt:new Date(),etag}});
 await db.mediaOperation.update({where:{idempotencyKey:`vault-upload:${id}`},data:{status:"SUCCEEDED",completedAt:new Date(),lastError:null}});
}
export async function readVaultMedia(userId:string,id:string) {
 return mediaStorage.read(privateVaultKey(userId,id));
}
