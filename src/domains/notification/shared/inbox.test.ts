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

import {inboxClassification} from "./inbox-classification";
import {inboxListDisplay} from "./inbox";
test("classification uses source codes and metadata, never message or title",()=>{
 assert.equal(inboxClassification({type:"SYSTEM_JOB",priority:"URGENT",metadata:{taskItemId:"x"}}).kind,"system");
 assert.equal(inboxClassification({type:"UNKNOWN",metadata:{taskItemId:"x"}}).kind,"activity");
 assert.equal(inboxClassification({type:"UNKNOWN"}).kind,"other");
 const technicalWork=inboxClassification({type:"TASK_TECHNICAL",taskId:"task",metadata:{technicalIssueId:"issue"}});assert.equal(technicalWork.kind,"activity");assert.equal(technicalWork.group,"technical");
 assert.equal(inboxClassification({type:"PAYMENT_RECEIVED",metadata:{targetType:"ORDER"}}).group,"payments");
 assert.equal(inboxClassification({type:"ACQUISITION_CREATED"}).group,"stock");
 assert.equal(inboxClassification({type:"WORK_UPDATED",priority:"URGENT"}).severity,"attention");
 assert.equal(inboxClassification({type:"SYSTEM_JOB",priority:"URGENT"}).severity,"error");
 const row={type:"SYSTEM_JOB",priority:"URGENT",title:"Acquisition Spec FAILED",message:"Transaction API error: sensitive diagnostic",metadata:null};
 assert.ok(!inboxListDisplay(row).message.includes("Transaction API"));assert.equal(inboxDisplay(row).message,row.message);
});
