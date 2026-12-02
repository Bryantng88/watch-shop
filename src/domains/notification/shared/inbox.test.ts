import assert from "node:assert/strict";
import {test} from "node:test";
import {inboxDisplay,safeNotificationRoute,inboxGroup} from "./inbox";
test("notification destinations are internal and preserve business context",()=>{
 for(const value of ["javascript:alert(1)","https://evil.invalid","//evil.invalid","/admin/../secret","/admin/\\evil","/admin/%2e%2e/secret",null])assert.equal(safeNotificationRoute(value),null);
 assert.equal(safeNotificationRoute("/admin/personal-work?item=a&entry=b"),"/admin/personal-work?item=a&entry=b");
 assert.equal(safeNotificationRoute("/admin/acquisitions?focus=a"),"/admin/acquisitions?focus=a");
});
test("rich presentation is used without discarding legacy notifications",()=>{
 assert.deepEqual(inboxDisplay({title:"Old title",message:"Old message",metadata:{presentation:{title:"CV-50",body:"Vi cập nhật"}}}),{title:"CV-50",message:"Vi cập nhật"});
 assert.deepEqual(inboxDisplay({title:"Old title",message:"Old message",metadata:null}),{title:"Old title",message:"Old message"});
 assert.equal(inboxGroup("WORK_UPDATED"),"Công việc");assert.equal(inboxGroup("technical_issue.created"),"Kỹ thuật");assert.equal(inboxGroup("watch.media.ready_for_publish"),"Media");
});
