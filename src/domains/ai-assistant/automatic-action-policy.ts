import type {Conversation} from "./simulation";
import {personalWorkDraftItems} from "./personal-work-contract";
import type {ReviewBinding} from "./review-approval";
export type AutomaticAssistantKind="personal-work"|"personal-update"|"business"|"media-post";
export type AutomaticAssistantAction={kind:AutomaticAssistantKind;revision:number;sourceMessageId:string;status:"QUEUED"|"PROCESSING"|"SUCCEEDED"|"FAILED";leaseToken?:string;leaseUntil?:string};
/** Narrow allowlist after canonical currentReview has resolved one current kind.
 * Stale historical protected drafts must not block a new ordinary request. */
export function automaticAssistantKind(state:Conversation,kind:ReviewBinding["kind"]|undefined):AutomaticAssistantKind|null{
 if(kind==="personal-work"&&state.personalWorkDraft&&!personalWorkDraftItems(state.personalWorkDraft).some(item=>item.plan.codex))return kind;
 if(kind==="personal-update"&&state.personalWorkUpdateDraft)return kind;
 if(kind==="business"&&state.customerRequest)return kind;
 if(kind==="media-post"&&state.mediaPostDraft)return kind;
 return null;
}
