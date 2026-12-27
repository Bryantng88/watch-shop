export type EventAudienceGroup={key:string;label:string;kind:"CHAT"|"ROLE";userIds:string[]};
export function eventAudienceRecipients(groups:EventAudienceGroup[],keys:string[],ownerId?:string){return [...new Set(groups.filter(group=>keys.includes(group.key)).flatMap(group=>group.userIds))].filter(id=>id!==ownerId);}
