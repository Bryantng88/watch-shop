export const CHAT_STORAGE_POLICY = {
 draftRetentionDays: 7,
 unfinishedUploadHours: 24,
 pendingBytesPerUser: 64 * 1024 * 1024,
 messageWindow: 150,
} as const;
export function expiredDraftWhere(now:Date) {
 return {messageId:null,boundAt:null,deletionQueuedAt:null,AND:[{OR:[{uploadLeaseUntil:null},{uploadLeaseUntil:{lt:now}}]},{OR:[{ready:true,createdAt:{lt:new Date(now.getTime()-CHAT_STORAGE_POLICY.draftRetentionDays*86400000)}},{ready:false,createdAt:{lt:new Date(now.getTime()-CHAT_STORAGE_POLICY.unfinishedUploadHours*3600000)}}]}]};
}
export function chatStorageKeyIsOwned(key:string,attachmentId:string) {
 return /^media\/work\/internal-chat\/[\w-]{1,128}\/[\w-]{1,128}$/.test(key)&&key.endsWith("/"+attachmentId);
}
