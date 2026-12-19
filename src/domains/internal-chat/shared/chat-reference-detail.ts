import type { ChatReference } from "./chat.types";
export type ChatReferenceDetail = {
  reference: ChatReference;
  imageUrl?: string | null;
  facts: Array<{label:string;value:string}>;
  items: Array<{title:string;detail?:string;done?:boolean}>;
};
