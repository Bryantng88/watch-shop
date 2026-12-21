import assert from "node:assert/strict";
import test from "node:test";
import {audienceMatches,channelEnabled,defaultPolicy,notificationIsCurrent,policyInput,preferenceInput} from "./policy";
test("quiet defaults enable actionable work and reviews, not ordinary business saves",()=>{
 assert.equal(defaultPolicy("WORK_ASSIGNED").inboxEnabled,true);
 assert.equal(defaultPolicy("WORK_REMINDER").pushEnabled,true);
 assert.equal(defaultPolicy("watch.image.submitted").inboxEnabled,true);
 for(const event of ["order.created","payment.created","technical_issue.started","unknown.new.event"])assert.equal(defaultPolicy(event).inboxEnabled,false);
});
test("preferences can narrow each channel and never override an admin-off channel",()=>{
 const policy={...defaultPolicy("WORK_ASSIGNED"),inboxEnabled:false,pushEnabled:true};
 assert.equal(channelEnabled(policy,{inboxMuted:false},"inbox"),false);
 assert.equal(channelEnabled(policy,{pushMuted:true},"push"),false);
 assert.equal(channelEnabled(policy,{pushMuted:false},"push"),true);
});
test("custom recipients match only explicit user IDs or current roles",()=>{
 const policy={recipientMode:"CUSTOM" as const,userIds:["staff"],roleNames:["MEDIA"]};
 assert.equal(audienceMatches(policy,{id:"staff",roles:[]}),true);
 assert.equal(audienceMatches(policy,{id:"other",roles:["MEDIA"]}),true);
 assert.equal(audienceMatches(policy,{id:"other",roles:["ADMIN"]}),false);
});
test("rollout uses a fixed inclusive boundary and never fabricates read state",()=>{
 const boundary=new Date("2026-12-21T10:00:00Z");
 assert.equal(notificationIsCurrent(new Date(boundary.getTime()-1),boundary),false);
 assert.equal(notificationIsCurrent(boundary,boundary),true);
 assert.equal(notificationIsCurrent(new Date(boundary.getTime()+1),boundary),true,"a new semantic update may re-enter the current inbox");

});
test("self-service schema rejects another owner and global policy fields",()=>{
 const input={eventKey:"WORK_ASSIGNED",inboxMuted:true,pushMuted:true,version:0};
 assert.equal(preferenceInput.safeParse(input).success,true);
 for(const extra of [{userId:"other"},{inboxEnabled:true},{roleNames:["ADMIN"]}])assert.equal(preferenceInput.safeParse({...input,...extra}).success,false);
 assert.equal(policyInput.safeParse({...defaultPolicy("WORK_ASSIGNED"),recipientMode:"CUSTOM"}).success,false);
});
