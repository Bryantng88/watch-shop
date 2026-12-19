import test from "node:test";
import assert from "node:assert/strict";
import {mobileBusinessReturn,mobileBusinessSection} from "./mobile-business-routes";
test("business return context recognizes only existing local screens",()=>{
 assert.equal(mobileBusinessReturn("/admin/ben/watches?q=seiko&page=2"),"watches");
 assert.equal(mobileBusinessReturn("/admin/ben/media?stage=PUBLISH"),"media");
 for(const value of ["https://evil.test/admin/ben/media","//evil.test/admin/ben/watches","/admin/ben/media\\evil","/admin/users","/admin/ben/media-extra",null])assert.equal(mobileBusinessReturn(value),null);
 assert.equal(mobileBusinessSection("/admin/services/technician"),"technical");
});
