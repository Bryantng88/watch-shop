/** Reserved self-DM identity. Ordinary direct chats still require two distinct people. */
export function personalVaultConversationKey(userId:string){return "VAULT:"+userId;}
export function isPersonalVaultConversation(room:{kind:string;key:string;createdByUserId:string|null;firstUserId:string|null;secondUserId:string|null}){
 return room.kind==="DIRECT"&&!!room.firstUserId&&room.firstUserId===room.secondUserId&&room.createdByUserId===room.firstUserId&&room.key===personalVaultConversationKey(room.firstUserId);
}
