import type { PersonalWorkItem, PersonalWorkShare } from "./personal-work.types";
const setKey=(values:string[])=>JSON.stringify([...new Set(values)].sort());
export function sharesChanged(before:PersonalWorkShare[],after:PersonalWorkShare[]){
 return setKey(before.map(s=>`${s.user.id}:${s.accessLevel}`))!==setKey(after.map(s=>`${s.user.id}:${s.accessLevel}`));
}
export function personalWorkEditPatch<T extends {title:string;note:string|null;domain:string;categoryKey:string;workType:string|null;tags:string[];targets:PersonalWorkItem["targets"];dueAt?:string|null;scheduledEndAt?:string|null;reminderMinutes:number|null;estimatedDays:number}>(before:PersonalWorkItem,next:T){
 const patch:Partial<T>={};
 const same=(key:keyof T)=>{
  if(key==="categoryKey")return (before.workKind?.key||before.category.key)===next.categoryKey;
  if(key==="tags")return setKey(before.tags)===setKey(next.tags);
  if(key==="targets")return setKey(before.targets.map(t=>`${t.type}:${t.id}`))===setKey(next.targets.map(t=>`${t.type}:${t.id}`));
  if(key==="note")return (before.note||"")===(next.note||"");
  return before[key as keyof PersonalWorkItem]===next[key];
 };
 for(const key of Object.keys(next) as (keyof T)[])if(!same(key))patch[key]=next[key];
 return patch;
}
