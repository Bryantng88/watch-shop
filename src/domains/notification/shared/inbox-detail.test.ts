import assert from 'node:assert/strict';
import test from 'node:test';
import {inboxActivityFacts} from './inbox-detail';
import {parseInboxItem} from './inbox';
test('notification facts show changes without returning private metadata',()=>{
 const facts=inboxActivityFacts({checklistTitle:'Kiểm tra máy',status:'DONE',previousStatus:'IN_PROGRESS',progressPercent:100,token:'private-token',objectKey:'private/path'},null);
 assert.deepEqual(facts,[{label:'Đầu việc',value:'Kiểm tra máy'},{label:'Trạng thái',value:'Đang xử lý → Đã xong'},{label:'Tiến độ',value:'100%'}]);assert(!JSON.stringify(facts).includes('private'));
});
test('file names and real deadline changes are distinct facts; missing fields are omitted',()=>{
 assert.deepEqual(inboxActivityFacts({attachmentKind:'IMAGE'},'corum-truoc-sua.jpg'),[{label:'Ảnh / tệp',value:'corum-truoc-sua.jpg'}]);
 assert.equal(inboxActivityFacts({deadlineAt:'2026-12-16T10:00:00Z',previousDeadlineAt:'2026-12-15T10:00:00Z'},null)[0].label,'Hạn xử lý');assert.deepEqual(inboxActivityFacts({progressPercent:200,deadlineAt:'invalid'},null),[]);
});
test('detail parser rejects malformed extra facts',()=>{
 const base={id:'n1',type:'WORK_UPDATED',title:'CV',message:'Update',priority:'NORMAL',isRead:false,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),group:'Công việc',destination:null,unavailableReason:null};
 assert.throws(()=>parseInboxItem({...base,detailFacts:[{label:'Tệp',value:{token:'private'}}]}));assert.equal(parseInboxItem({...base,detailFacts:[{label:'Tệp',value:'image.jpg'}]}).detailFacts?.length,1);
});
