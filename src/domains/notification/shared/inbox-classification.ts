/** Source descriptors are shared by DTO classification and database filters. Never inspect titles. */
export type SourceRule={prefixes?:readonly string[];suffixes?:readonly string[];types?:readonly string[];targets?:readonly string[];fields?:readonly string[];task?:boolean};
export type SourceRow={type:string;priority?:string;metadata?:unknown;taskId?:string|null};
export const SYSTEM_SOURCE:SourceRule={prefixes:["SYSTEM_","JOB_","BEN_PERMISSION_"]};
export const ACTIVITY_SOURCE:SourceRule={prefixes:["WORK_","TASK_","task.","SUBTASK_","BEN_","PERSONAL_","SALES_CODEX_"],fields:["taskItemId"],task:true};
export const GROUP_RULES=[
 {value:"payments",label:"Thanh toán",rule:{prefixes:["PAYMENT_","payment."],targets:["PAYMENT"],fields:["paymentId"]}},
 {value:"orders",label:"Đơn hàng",rule:{prefixes:["ORDER_","order.","SHIPMENT_","shipment."],targets:["ORDER","SHIPMENT"],fields:["orderId","shipmentId"]}},
 {value:"stock",label:"Kho hàng",rule:{prefixes:["ACQUISITION_","acquisition.","PURCHASE_","purchase.","PRODUCT_","product."],types:["WATCH_PRICE_UPDATED"],targets:["ACQUISITION","PRODUCT"],fields:["acquisitionId"]}},
 {value:"technical",label:"Kỹ thuật",rule:{prefixes:["TECHNICAL_","technical_","technical.","SERVICE_","service.","CUSTOMER_AI_"],targets:["TECHNICAL_ISSUE","SERVICE_REQUEST"],fields:["technicalIssueId","serviceRequestId"]}},
 {value:"media",label:"Media",rule:{prefixes:["WATCH_","watch.","MEDIA_","media.","CONTENT_","content.","PUBLISH_","publish."],targets:["WATCH","MEDIA_POST","CONTENT","IMAGE"],fields:["watchId","productId"]}},
 {value:"work",label:"Công việc",rule:ACTIVITY_SOURCE},
] as const satisfies readonly {value:string;label:string;rule:SourceRule}[];
export const BUSINESS_SOURCE:SourceRule={prefixes:GROUP_RULES.filter(group=>group.value!=="work").flatMap(group=>[...((group.rule as SourceRule).prefixes||[])]),targets:GROUP_RULES.filter(group=>group.value!=="work").flatMap(group=>[...((group.rule as SourceRule).targets||[])]),fields:["businessEventLogId",...GROUP_RULES.filter(group=>group.value!=="work").flatMap(group=>[...((group.rule as SourceRule).fields||[])])]};
export const FAILURE_SOURCE:SourceRule={suffixes:["_FAILED",".failed","_ERROR",".error"]};
export const INBOX_KINDS=[{value:"all",label:"Tất cả loại"},{value:"activity",label:"Công việc & hoạt động"},{value:"business",label:"Nghiệp vụ"},{value:"system",label:"Hệ thống"},{value:"other",label:"Chưa phân loại"}] as const;
export const INBOX_SEVERITIES=[{value:"all",label:"Tất cả mức độ"},{value:"attention",label:"Cần chú ý"},{value:"error",label:"Lỗi"}] as const;
export function sourceMatches(row:SourceRow,rule:SourceRule){
 const type=row.type.toLowerCase(),m=row.metadata&&typeof row.metadata==="object"?row.metadata as Record<string,unknown>:{};
 return Boolean(rule.prefixes?.some(p=>type.startsWith(p.toLowerCase()))||rule.suffixes?.some(p=>type.endsWith(p.toLowerCase()))||rule.types?.some(p=>type===p.toLowerCase())||rule.targets?.includes(String(m.targetType))||rule.fields?.some(key=>typeof m[key]==="string")||rule.task&&row.taskId!=null);
}
export function inboxClassification(row:SourceRow){
 const system=sourceMatches(row,SYSTEM_SOURCE),activity=!system&&sourceMatches(row,ACTIVITY_SOURCE),business=!system&&!activity&&sourceMatches(row,BUSINESS_SOURCE);
 const kind=system?"system":activity?"activity":business?"business":"other";
 const group=system?undefined:GROUP_RULES.find(group=>sourceMatches(row,group.rule));
 const severity=sourceMatches(row,FAILURE_SOURCE)||system&&row.priority==="URGENT"?"error":["HIGH","URGENT"].includes(row.priority||"")?"attention":"normal";
 return {kind,kindLabel:INBOX_KINDS.find(item=>item.value===kind)!.label,group:group?.value||"other",groupLabel:group?.label||"Khác",severity,severityLabel:severity==="error"?"Lỗi":severity==="attention"?"Cần chú ý":"Thông thường"};
}

/** Workspace destinations; status is a separate child view, not a second category filter. */
export const INBOX_NAVIGATION=[
 {value:"all",label:"Tất cả",kind:"all",group:"all"},
 {value:"work",label:"Công việc & hoạt động",kind:"activity",group:"all"},
 {value:"orders",label:"Đơn hàng",kind:"all",group:"orders"},
 {value:"payments",label:"Thanh toán",kind:"all",group:"payments"},
 {value:"stock",label:"Kho hàng",kind:"all",group:"stock"},
 {value:"technical",label:"Kỹ thuật",kind:"all",group:"technical"},
 {value:"media",label:"Media",kind:"all",group:"media"},
 {value:"system",label:"Hệ thống",kind:"system",group:"all"},
 {value:"business-other",label:"Nghiệp vụ khác",kind:"business",group:"other"},
 {value:"unclassified",label:"Chưa phân loại",kind:"other",group:"all"},
] as const;
