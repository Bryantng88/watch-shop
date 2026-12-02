import assert from "node:assert/strict";
import {test} from "node:test";
import {notificationText,workUpdatePresentation} from "./work-push-presentation";
const input={title:"Setup quán cà phê CàLab",number:50,entryTitle:"Lắp 3 Camera",actor:"Vi",body:"Đã lắp xong 2 camera",activityTitle:"Cập nhật đầu việc",metadata:null,fullRead:true};
test("update presentation identifies work, actor and entry with a bounded excerpt",()=>{
  assert.deepEqual(workUpdatePresentation(input),{title:"CV-50 · Setup quán cà phê CàLab",body:"Vi cập nhật “Lắp 3 Camera”: Đã lắp xong 2 camera",actor:"Vi"});
  const partial=workUpdatePresentation({...input,fullRead:false});
  assert.equal(partial.title,"Lắp 3 Camera");assert.ok(!JSON.stringify(partial).includes("CàLab"));
  assert.equal(Array.from(notificationText("x".repeat(300),110)).length,110);
  assert.ok(notificationText("x".repeat(300),110).endsWith("…"));
  assert.equal(notificationText("Vi\n\u202e cập nhật",40),"Vi cập nhật");
});
test("completion and deadline changes use action-specific descriptions in Vietnam time",()=>{
  assert.equal(workUpdatePresentation({...input,activityTitle:"Hoàn thành đầu việc"}).body,"Vi đã hoàn thành “Lắp 3 Camera”");
  const deadline=workUpdatePresentation({...input,activityTitle:"Sửa đầu việc",metadata:{deadlineAt:"2026-12-05T10:00:00Z",previousDeadlineAt:null}});
  assert.match(deadline.body,/Vi đổi hạn “Lắp 3 Camera” sang/);assert.match(deadline.body,/05\/12/);assert.match(deadline.body,/17:00/);
});
