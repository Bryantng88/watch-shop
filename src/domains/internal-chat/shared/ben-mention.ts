/** Only a freshly sent, explicit @Ben mention creates a request. Old history is never scanned. */
export function benMentionCommand(body: string): string | null {
 const mention=/(^|\s)@Ben(?=$|[\s,:])/i.exec(body);
 if(!mention)return null;
 return body.slice(mention.index+mention[0].length).replace(/^[\s,:]+/,"").trim();
}
/** Only a newly sent message in the authenticated owner's vault calls Ben implicitly. */
export function benChatCommand(body: string, privateVault: boolean): string | null {
 return privateVault ? benMentionCommand(body) ?? body.trim() : benMentionCommand(body);
}
export const BEN_PRIVATE_REPLY="Ben đã trả lời người gọi. Phần chi tiết được giữ riêng theo quyền truy cập.";
export const BEN_READY_REPLY="Ben đã trả lời yêu cầu này.";
