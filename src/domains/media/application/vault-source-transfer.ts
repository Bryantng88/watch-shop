import {mediaPathPolicy} from "../core/media-path.policy";
import {privateVaultKey} from "./private-vault-media";
import {executeMediaMove} from "./media-operation.service";
import {registerExistingMediaObject} from "./media-ingest.service";
import {prisma} from "@/server/db/client";
/** Copies only into an allowlisted Media source pool; it never publishes to a website. */
export async function copyVaultToMediaSource(input:{id:string;fileId:string;userId:string;destination:"INLINE"|"EDIT"|"COVER";segment:"MEN"|"WOMEN"|"UNISEX";name:string}) {
 const root=mediaPathPolicy.sourceRoot({segment:input.segment,purpose:input.destination.toLowerCase() as "inline"|"edit"|"cover"});
 const idempotencyKey=`vault-source:${input.id}:${input.fileId}`;
 const flatKey=`${root}/${input.id}-${input.fileId}.webp`,legacyKey=`${root}/${input.id}/${input.fileId}.webp`;
 const previous=await prisma.mediaOperation.findUnique({where:{idempotencyKey},select:{destinationKey:true}});
 const destinationKey=previous?.destinationKey||flatKey;
 if(destinationKey!==flatKey&&destinationKey!==legacyKey)throw new Error("Media transfer destination changed.");
 await executeMediaMove({idempotencyKey,sourceKey:privateVaultKey(input.userId,input.fileId),destinationKey,deleteSource:false,requestedByUserId:input.userId});
 return registerExistingMediaObject({storageKey:destinationKey,originalFileName:input.name});
}
