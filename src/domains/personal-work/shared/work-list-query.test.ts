import assert from "node:assert/strict";
import test from "node:test";
import {matchesWorkList,compareWorkList,workViewCounts,type WorkListQuery} from "./work-list-query";
import type {PersonalWorkItem} from "./personal-work.types";
function item(overrides:Partial<PersonalWorkItem>={}):PersonalWorkItem{return {id:"work",title:"Work",note:null,status:"TODO",priority:"MEDIUM",dueAt:"2026-11-27T09:00:00+07:00",scheduledEndAt:null,estimatedDays:1,completedAt:null,domain:"GENERAL",category:{key:"GENERAL",label:"Cá nhân",domain:"GENERAL",color:"#64748b",isDefault:true},workType:null,targets:[],progressPercent:0,progressMode:"MANUAL",checklistLockedAt:null,activities:[],checklist:[],tags:[],calendar:{synced:false,htmlLink:null,lastSyncedAt:null},access:"OWNER",owner:{id:"u",name:"User",email:"fixture@example.invalid",avatarUrl:null},sharedWith:[],...overrides};}
const query:WorkListQuery={view:"ALL",scope:"ALL",domain:"ALL",day:"2026-11-27"};
test("counts use the same predicates over every authorized item, not a loaded page",()=>{
 const rows=[...Array.from({length:65},(_,i)=>item({id:String(i)})),item({status:"DONE"}),item({status:"CANCELLED"}),item({dueAt:null}),item({dueAt:"2026-11-26T10:00:00+07:00"}),item({dueAt:"2026-11-28T10:00:00+07:00"}),item({workType:"EVENT"}),item({workType:"CONTINUOUS",dueAt:null,status:"IN_PROGRESS"})];
 const counts=workViewCounts(rows,query);assert.equal(counts.OPEN,68);assert.equal(counts.ALL,70);assert.equal(counts.TODAY,67);assert.equal(counts.OVERDUE,1);assert.equal(counts.UPCOMING,1);assert.equal(counts.DONE,1);assert.equal(counts.CANCELLED,1);assert.equal(counts.EVENTS,1);
});
test("scope and custom category apply to every view; entry-only recipients retain their projected scope",()=>{
 const shared=item({access:"VIEWER"});assert.equal(matchesWorkList(shared,{...query,scope:"MINE"}),false);assert.equal(matchesWorkList(shared,{...query,scope:"SHARED"}),true);assert.equal(matchesWorkList({...shared,checklistOnly:true},{...query,scope:"MINE"}),true);assert.equal(matchesWorkList(shared,{...query,domain:"MEDIA"}),false);
});
test("Vietnam midnight and stable ties do not skip or duplicate rows",()=>{
 assert.equal(matchesWorkList(item({dueAt:"2026-11-27T17:00:00Z"}),{...query,view:"UPCOMING"}),true);
 const rows=Array.from({length:75},(_,i)=>item({id:String(i).padStart(3,"0"),createdAt:"2026-11-27T00:00:00Z"})).reverse().sort(compareWorkList);assert.equal(new Set(rows.map(x=>x.id)).size,75);assert.deepEqual(rows.map(x=>x.id),[...rows].reverse().sort(compareWorkList).map(x=>x.id));
});

test("new work comes first regardless of due date, continuous type or updates to older work",()=>{
 const rows=[
  item({id:"old-continuous",workType:"CONTINUOUS",createdAt:"2026-11-20T00:00:00Z",updatedAt:"2026-11-30T00:00:00Z",dueAt:null}),
  item({id:"old-overdue",createdAt:"2026-11-21T00:00:00Z",dueAt:"2026-11-01T00:00:00Z"}),
  item({id:"old-edited",createdAt:"2026-11-22T00:00:00Z",updatedAt:"2026-12-01T00:00:00Z",dueAt:null}),
  item({id:"new-work",createdAt:"2026-11-27T12:00:00Z",dueAt:"2026-12-20T00:00:00Z"}),
 ];
 assert.deepEqual(rows.sort(compareWorkList).map(row=>row.id),["new-work","old-edited","old-overdue","old-continuous"]);
});

test("every list view keeps descending creation order after its own filter",()=>{
 for(const view of ["OPEN","TODAY","OVERDUE","UPCOMING","ALL","EVENTS","DONE","CANCELLED"] as const){
  const fields:Partial<PersonalWorkItem>={dueAt:view==="OVERDUE"?"2026-11-26T09:00:00+07:00":view==="UPCOMING"?"2026-11-28T09:00:00+07:00":"2026-11-27T09:00:00+07:00",workType:view==="EVENTS"?"EVENT":null,status:view==="DONE"?"DONE":view==="CANCELLED"?"CANCELLED":"TODO"};
  const rows=[item({...fields,id:"old",createdAt:"2026-11-20T00:00:00Z"}),item({...fields,id:"new",createdAt:"2026-11-27T00:00:00Z"})];
  assert.deepEqual(rows.filter(row=>matchesWorkList(row,{...query,view})).sort(compareWorkList).map(row=>row.id),["new","old"],view);
 }
});

test("newest-first ordering stays stable across page boundaries and legacy timestamps",()=>{
 const rows=Array.from({length:75},(_,i)=>item({id:String(i).padStart(3,"0"),createdAt:new Date(Date.UTC(2026,10,1,0,i)).toISOString(),dueAt:i%2?null:"2026-01-01T00:00:00Z",workType:i%3?null:"CONTINUOUS"})).reverse().sort(compareWorkList);
 const pages=[rows.slice(0,30),rows.slice(30,60),rows.slice(60)];
 assert.deepEqual(pages.flat().map(row=>row.id),Array.from({length:75},(_,i)=>String(74-i).padStart(3,"0")));
 assert.deepEqual([item({id:"no-date"}),item({id:"legacy",updatedAt:"2026-11-22T00:00:00Z"}),item({id:"invalid",createdAt:"invalid",updatedAt:"invalid"})].sort(compareWorkList).map(row=>row.id),["legacy","invalid","no-date"]);
});

test("open shortcut excludes events, recurring work and finished work, with scope and category retained",()=>{
 const rows=[item({id:"mine"}),item({id:"shared",access:"VIEWER"}),item({id:"event",workType:"EVENT"}),item({id:"recurring",workType:"CONTINUOUS"}),item({id:"done",status:"DONE"}),item({id:"canceled",status:"CANCELLED"})];
 assert.deepEqual(rows.filter(row=>matchesWorkList(row,{...query,view:"OPEN",scope:"MINE"})).map(row=>row.id),["mine"]);
 assert.equal(workViewCounts(rows,{...query,scope:"SHARED"}).OPEN,1);
 assert.equal(workViewCounts(rows,{...query,domain:"MEDIA"}).OPEN,0);
});

test("title search ignores case and accents while preserving scope and view",()=>{
 const task=item({title:"Kiểm tra đồng hồ Seiko"});
 assert.equal(matchesWorkList(task,{...query,q:" KIEM TRA "}),true);
 assert.equal(matchesWorkList(task,{...query,q:"Rolex"}),false);
 assert.equal(matchesWorkList(task,{...query,q:"Seiko",scope:"SHARED"}),false);
 assert.equal(matchesWorkList(task,{...query,q:"Seiko",view:"DONE"}),false);
 const rows=[task,item({id:"other",title:"Rolex"})];
 assert.equal(workViewCounts(rows,{...query,q:"Seiko"}).ALL,1);
});
