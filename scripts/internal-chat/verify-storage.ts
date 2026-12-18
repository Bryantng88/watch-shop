import {open} from "node:fs/promises";
import {prisma} from "../../src/server/db/client";
import {mediaStorage} from "../../src/domains/media/storage";
import {verifyChatStorageIntegrity} from "../../src/domains/internal-chat/server/chat-storage.service";
async function main(){
 const index=process.argv.indexOf("--manifest");
 if(index>=0){const path=process.argv[index+1];if(!path||path.startsWith("--"))throw new Error("Missing new manifest path");const out=await open(path,"wx",0o600);let cursor:string|undefined;
 try{await out.write(JSON.stringify({format:1,createdAt:new Date().toISOString(),scope:"sent-chat-files"})+"\n");for(;;){const rows=await prisma.internalChatAttachment.findMany({where:{ready:true,messageId:{not:null},deletionQueuedAt:null},orderBy:{id:"asc"},take:100,...(cursor?{cursor:{id:cursor},skip:1}:{})});if(!rows.length)break;for(const r of rows)await out.write(JSON.stringify({id:r.id,key:r.fileKey,size:r.size,sha256:r.checksum})+"\n");cursor=rows.at(-1)!.id;}}finally{await out.close();}}
 const result=await verifyChatStorageIntegrity(prisma,mediaStorage,process.argv.includes("--checksums"));console.log(JSON.stringify(result));if(!result.passed)process.exitCode=1;}
main().catch(()=>{console.error("Chat storage integrity check failed; no files changed.");process.exitCode=1;}).finally(()=>prisma.$disconnect());
