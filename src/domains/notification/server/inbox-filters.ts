import {SYSTEM_HEALTH_PREFIXES} from "../shared/system-health-source";
import {Prisma} from "@prisma/client";
import {SYSTEM_SOURCE,ACTIVITY_SOURCE,BUSINESS_SOURCE,FAILURE_SOURCE,GROUP_RULES,type SourceRule} from "../shared/inbox-classification";
type Where=Prisma.NotificationWhereInput;
function source(rule:SourceRule):Where{return {OR:[...(rule.prefixes||[]).map(value=>({type:{startsWith:value,mode:"insensitive" as const}})),...(rule.suffixes||[]).map(value=>({type:{endsWith:value,mode:"insensitive" as const}})),...(rule.types||[]).map(value=>({type:{equals:value,mode:"insensitive" as const}})),...(rule.targets||[]).map(value=>({AND:[{metadata:{path:["targetType"],not:Prisma.AnyNull}},{metadata:{path:["targetType"],equals:value}}]})),...(rule.fields||[]).map(key=>({AND:[{metadata:{path:[key],not:Prisma.AnyNull}},{metadata:{path:[key],string_starts_with:""}}]})),...(rule.task?[{taskId:{not:null}}]:[])]};}
const system=source(SYSTEM_SOURCE),activity={AND:[{NOT:system},source(ACTIVITY_SOURCE)]},business={AND:[{NOT:{OR:[system,activity]}},source(BUSINESS_SOURCE)]};
const kinds:Record<string,Where>={system,activity,business,other:{NOT:{OR:[system,activity,business]}}};
const error:Where={OR:[source(FAILURE_SOURCE),{AND:[system,{priority:"URGENT"}]}]};
export function kindFilter(value:string){return Object.prototype.hasOwnProperty.call(kinds,value)?kinds[value]:undefined;}
export function severityFilter(value:string):Where|undefined{return value==="error"?error:value==="attention"?{AND:[{NOT:error},{priority:{in:["HIGH","URGENT"]}}]}:undefined;}
export function groupFilter(value:string):Where|undefined{
 if(value==="business")return {OR:[business,...GROUP_RULES.filter(group=>group.value!=="work").map(group=>groupFilter(group.value)!)]};
 const index=GROUP_RULES.findIndex(group=>group.value===value);
 if(index>=0)return {AND:[{NOT:system},...(index?[{NOT:{OR:GROUP_RULES.slice(0,index).map(group=>source(group.rule))}}]:[]),source(GROUP_RULES[index].rule)]};
 if(value==="other")return {OR:[system,{NOT:{OR:GROUP_RULES.map(group=>source(group.rule))}}]};
}

export function systemHealthWhere():Where{return {OR:SYSTEM_HEALTH_PREFIXES.map(prefix=>({type:{startsWith:prefix,mode:"insensitive" as const}}))};}
