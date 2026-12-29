import assert from "node:assert/strict";
import test from "node:test";
import {readUiResponse,uiFeedbackMessage} from "./read-ui-response";
const fallback="Chưa tải được hồ sơ kỹ thuật. Vui lòng thử lại.";
test("Safari parser diagnostics and non-JSON responses never become user messages",async()=>{
 assert.equal(uiFeedbackMessage(new DOMException("The string did not match the expected pattern.","SyntaxError"),fallback),fallback);
 await assert.rejects(readUiResponse(new Response("<html>Login</html>",{headers:{"Content-Type":"text/html"}}),fallback),{message:fallback});
 await assert.rejects(readUiResponse(new Response("not json",{status:502}),fallback),{message:fallback});
 assert.equal(uiFeedbackMessage(new TypeError("Failed to fetch"),fallback),fallback);
});
test("valid API payloads and actionable business errors are preserved",async()=>{
 assert.deepEqual(await readUiResponse(Response.json({items:[],counts:{ALL:0}}),fallback),{items:[],counts:{ALL:0}});
 const message="Bạn chưa có quyền xem hồ sơ kỹ thuật.";
 await assert.rejects(readUiResponse(Response.json({error:message},{status:403}),fallback),{message});
 assert.equal(uiFeedbackMessage(new Error(message),fallback),message);
});
