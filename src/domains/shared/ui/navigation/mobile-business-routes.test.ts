import test from "node:test";
import assert from "node:assert/strict";
import {benChatEntry,mobileBusinessReturn,mobileBusinessSection} from "./mobile-business-routes";

test("installed Ben launch uses the canonical chat screen only with existing Work access",()=>{
 assert.equal(benChatEntry({},true),"/admin/personal-work");
 assert.equal(benChatEntry({chat:"room-1",chatMessage:"message-1"},true),"/admin/personal-work?chat=room-1&chatMessage=message-1");
 assert.equal(benChatEntry({chat:"ben",chatMessage:"message-1"},true),"/admin/personal-work?chat=ben");
 for(const chat of ["https://evil.test", "../room",["room","other"]])assert.equal(benChatEntry({chat},true),"/admin/personal-work");
 assert.equal(benChatEntry({chat:"room-1"},false),null);
});
test("business return context recognizes only existing local screens",()=>{
 assert.equal(mobileBusinessReturn("/admin/ben/watches?q=seiko&page=2"),"watches");
 assert.equal(mobileBusinessReturn("/admin/ben/media?stage=PUBLISH"),"media");
 for(const value of ["https://evil.test/admin/ben/media","//evil.test/admin/ben/watches","/admin/ben/media\\evil","/admin/users","/admin/ben/media-extra",null])assert.equal(mobileBusinessReturn(value),null);
 assert.equal(mobileBusinessSection("/admin/services/technician"),"technical");
});
