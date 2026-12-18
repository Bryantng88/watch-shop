import type {ChatMessage} from "./chat.types";
import {CHAT_STORAGE_POLICY} from "./chat-storage-policy";
export function boundedMessageWindow(rows:ChatMessage[],older:boolean) {
 const limit=CHAT_STORAGE_POLICY.messageWindow;
 return {items:older?rows.slice(0,limit):rows.slice(-limit),trimmed:rows.length>limit};
}
