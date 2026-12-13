import assert from "node:assert/strict";
import {test} from "node:test";
import {personalWorkEditPatch,sharesChanged} from "./edit-patch";
import type {PersonalWorkItem,PersonalWorkShare} from "./personal-work.types";
const next={title:"Task",note:"",domain:"WATCHSHOP",categoryKey:"WATCHSHOP_MEDIA",workType:null,tags:["b","a"],targets:[{type:"WATCH" as const,id:"watch",label:"new label",secondary:null,href:"/watch"}],dueAt:null,scheduledEndAt:null,reminderMinutes:null,estimatedDays:1};
const original={...next,note:null,category:{key:"WATCHSHOP"},workKind:{key:"WATCHSHOP_MEDIA"},tags:["a","b"],targets:[{...next.targets[0],label:"old label"}]} as unknown as PersonalWorkItem;
test("unchanged edit sends no fields, including category subtype and target presentation",()=>assert.deepEqual(personalWorkEditPatch(original,next),{}));
test("single note edit does not resend tags, targets or schedule",()=>assert.deepEqual(personalWorkEditPatch(original,{...next,note:"changed"}),{note:"changed"}));
test("clearing a date remains an explicit null update",()=>assert.deepEqual(personalWorkEditPatch({...original,dueAt:"2026-12-13T00:00:00Z"},next),{dueAt:null}));
test("share order/view timestamps do not trigger writes; role changes do",()=>{
 const before=[{user:{id:"u"},accessLevel:"VIEWER",firstViewedAt:null}] as PersonalWorkShare[];
 assert.equal(sharesChanged(before,[{...before[0],firstViewedAt:"2026-12-13"}]),false);
 assert.equal(sharesChanged(before,[{...before[0],accessLevel:"EDITOR"}]),true);
});
