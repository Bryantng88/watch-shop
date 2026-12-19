import type { ChatReference } from "./chat.types";
export type ChatReferenceDetail = {
  reference: ChatReference;
  imageUrl?: string | null;
  code?: string;
  status?: string;
  amount?: {label:string;value:string};
  sections?: Array<{title:string;facts:Array<{label:string;value:string}>}>;
  facts: Array<{label:string;value:string}>;
  images?: Array<{url:string;label:string}>;
  items: Array<{title:string;detail?:string;done?:boolean;imageUrl?:string|null}>;
};
