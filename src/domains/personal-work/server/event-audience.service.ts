import {prisma,type DB,type Tx} from "@/server/db/client";
import {getAuthUserId} from "@/server/auth/auth-user-id";
import {listAnnouncementChatGroups} from "@/domains/internal-chat/server/announcement-audience.service";
import {listAnnouncementRoleGroups} from "@/domains/user/server/announcement-role-audience.service";
import {eventAudienceRecipients} from "../shared/event-audience";
import {queueEventAnnouncementNotification} from "@/domains/notification/server/work-push.service";
export async function personalEventAudience(auth:unknown,db:DB=prisma){
 const id=getAuthUserId(auth);if(!id||!await db.user.findFirst({where:{id,isActive:true,customer:{is:null},vendorTechnicalAccount:{is:null},OR:[{roles:{some:{name:"ADMIN"}}},{roles:{some:{permissions:{some:{code:"TASK_VIEW"}}}}}]},select:{id:true}}))throw new Error("Bạn không có quyền chọn nhóm nhận.");
 const [chat,roles]=await Promise.all([listAnnouncementChatGroups(db,id),listAnnouncementRoleGroups(db,id)]);return [...chat,...roles];
}
export async function shareEventAudience(db:Tx,item:{id:string;title:string},auth:unknown,keys:string[]){
 if(!Array.isArray(keys)||!keys.length||keys.length>50||keys.some(key=>typeof key!=="string"||key.length>200))throw new Error("Chọn từ 1 đến 50 nhóm nhận.");
 const ownerId=getAuthUserId(auth)!;const groups=await personalEventAudience(auth,db);if(keys.some(key=>!groups.some(group=>group.key===key)))throw new Error("Nhóm nhận đã thay đổi hoặc bạn không còn là thành viên. Tải lại nhóm trước khi gửi.");
 const ids=eventAudienceRecipients(groups,keys,ownerId);if(!ids.length)throw new Error("Nhóm đã chọn chưa có người nhận đang hoạt động và có quyền xem.");
 const existing=await db.personalTaskShare.findMany({where:{taskItemId:item.id},select:{userId:true}}),previous=new Set(existing.map(share=>share.userId));
 const newIds=ids.filter(id=>!previous.has(id));if(!newIds.length)return {recipientCount:0};
 await db.personalTaskShare.createMany({data:newIds.map(userId=>({taskItemId:item.id,userId,accessLevel:"VIEWER",sharedByUserId:ownerId})),skipDuplicates:true});
 const receiptId=crypto.randomUUID();for(const userId of newIds)await queueEventAnnouncementNotification(db,{key:`event:share:${item.id}:${receiptId}:${userId}`,userId,actorId:ownerId,taskItemId:item.id,title:item.title,route:`/admin/personal-work?item=${encodeURIComponent(item.id)}`});
 await db.taskItemActivity.create({data:{taskItemId:item.id,actorUserId:ownerId,sourceType:"SYSTEM",title:"Nhóm nhận sự kiện",body:groups.filter(group=>keys.includes(group.key)).map(group=>group.label).join(" · "),metadataJson:{source:"EVENT_AUDIENCE",groupKeys:[...new Set(keys)],recipientCount:ids.length}}});
 return {recipientCount:ids.length};
}
