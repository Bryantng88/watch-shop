import {prisma} from "../../src/server/db/client";
import {mediaStorage} from "../../src/domains/media/storage";
import {queueExpiredChatDrafts,drainChatStorageDeletions} from "../../src/domains/internal-chat/server/chat-storage.service";
import {expiredDraftWhere} from "../../src/domains/internal-chat/shared/chat-storage-policy";
async function main(){
 const apply=process.argv.includes("--apply");
 const target=new URL(process.env.DATABASE_URL||"");
 if(apply&&process.env.INTERNAL_CHAT_MAINTENANCE_ENABLED!=="1")throw new Error("Apply requires explicit maintenance configuration.");
 if(apply&&process.env.INTERNAL_CHAT_MAINTENANCE_DATABASE!==decodeURIComponent(target.pathname.slice(1)))throw new Error("Configured maintenance database does not match the active database.");
 const expired=await prisma.internalChatAttachment.count({where:expiredDraftWhere(new Date())});
 if(!apply){console.log(JSON.stringify({mode:"dry-run",expiredDrafts:expired,sentFilesDeleted:0}));return;}
 const queued=await queueExpiredChatDrafts(prisma);const drained=await drainChatStorageDeletions(prisma,mediaStorage);
 console.log(JSON.stringify({mode:"apply",...queued,...drained,sentFilesDeleted:0}));
}
main().catch(()=>{console.error("Chat storage maintenance failed; inspect private operational diagnostics.");process.exitCode=1;}).finally(()=>prisma.$disconnect());
