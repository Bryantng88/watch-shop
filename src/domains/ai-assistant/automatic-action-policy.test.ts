import assert from "node:assert/strict";
import test from "node:test";
import {automaticAssistantKind} from "./automatic-action-policy";
import type {Conversation} from "./simulation";
import type {PersonalWorkDraft} from "./personal-work-contract";
const base:Conversation={id:"fixture",title:"",context:null,messages:[],steps:[],tasks:[],approved:false,updatedAt:"2026-01-01T00:00:00Z"};
const draft:PersonalWorkDraft={revision:1,categoryLabel:"Chung",shares:[],plan:{kind:"TASK",title:"Tìm kính cho đồng hồ",note:null,categoryKey:"GENERAL",workType:null,dueAt:null,scheduledEndAt:null,tags:[],shares:[],priority:"MEDIUM",checklist:[],syncGoogle:false}};
test("ordinary complete work is eligible, but Codex work retains explicit Admin approval",()=>{
 assert.equal(automaticAssistantKind({...base,personalWorkDraft:draft},"personal-work"),"personal-work");
 assert.equal(automaticAssistantKind({...base,personalWorkDraft:{...draft,plan:{...draft.plan,codex:{startAt:null}}}},"personal-work"),null);
 assert.equal(automaticAssistantKind({...base,personalWorkDraft:{...draft,items:[draft,{...draft,plan:{...draft.plan,codex:{startAt:null}}}]}},"personal-work"),null);
});
test("missing drafts and protected or unknown operations never become automatic",()=>{
 for(const kind of ["ben-access","order","order-services","permission-support","code",undefined] as const)assert.equal(automaticAssistantKind({...base,personalWorkDraft:draft},kind),null);
 assert.equal(automaticAssistantKind(base,"personal-work"),null);
});
