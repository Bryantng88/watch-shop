import type { ChatReference } from "./chat.types";
export type ChatReferenceDetail = {
  reference: ChatReference;
  imageUrl?: string | null;
  facts: Array<{label:string;value:string}>;
  images?: Array<{url:string;label:string}>;
  items: Array<{title:string;detail?:string;done?:boolean;imageUrl?:string|null}>;
};
