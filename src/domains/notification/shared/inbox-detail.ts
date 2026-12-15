import {record} from './inbox';
export type InboxDetailFact={label:string;value:string};
const text=(value:unknown)=>typeof value==='string'?value.trim().slice(0,1000):'';
const status=(value:unknown)=>({TODO:'Chưa xử lý',OPEN:'Chưa xử lý',IN_PROGRESS:'Đang xử lý',DONE:'Đã xong',CANCELLED:'Đã hủy'}[String(value)]||text(value));
function date(value:unknown){if(value===null)return 'Chưa có hạn';if(typeof value!=='string'||!Number.isFinite(Date.parse(value)))return '';return new Intl.DateTimeFormat('vi-VN',{dateStyle:'short',timeStyle:'short',timeZone:'Asia/Ho_Chi_Minh'}).format(new Date(value));}
/** Only known, already-authorized activity fields become display facts; never expose raw metadata. */
export function inboxActivityFacts(metadata:unknown,body:string|null):InboxDetailFact[]{const m=record(metadata),facts:InboxDetailFact[]=[];
 if(text(m.checklistTitle))facts.push({label:'Đầu việc',value:text(m.checklistTitle)});
 if(text(m.attachmentKind)&&text(body))facts.push({label:String(m.attachmentKind).includes('DOCUMENT')?'Tài liệu':'Ảnh / tệp',value:text(body)});
 if(text(m.status)){const before=status(m.previousStatus),after=status(m.status);facts.push({label:'Trạng thái',value:before&&before!==after?`${before} → ${after}`:after});}
 if(typeof m.progressPercent==='number'&&Number.isFinite(m.progressPercent)&&m.progressPercent>=0&&m.progressPercent<=100)facts.push({label:'Tiến độ',value:`${m.progressPercent}%`});
 if('deadlineAt'in m&&date(m.deadlineAt)){const before=date(m.previousDeadlineAt),after=date(m.deadlineAt);facts.push({label:'Hạn xử lý',value:before&&before!==after?`${before} → ${after}`:after});}
 if('startAt'in m&&date(m.startAt)){const before=date(m.previousStartAt),after=date(m.startAt);facts.push({label:'Bắt đầu',value:before&&before!==after?`${before} → ${after}`:after});}
 return facts;
}
