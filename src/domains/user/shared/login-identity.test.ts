import test from "node:test";
import assert from "node:assert/strict";
import {accountEmailInput,isPlaceholderAccountEmail,optionalAccountEmail} from "./login-identity";
test("real account emails accept Gmail and Workspace addresses without claiming a Google link",()=>{
 assert.equal(accountEmailInput.parse("  Staff.Name@GMAIL.com "),"staff.name@gmail.com");
 assert.equal(accountEmailInput.parse("staff@company.vn"),"staff@company.vn");
 for(const email of ["admin@system.local","sale@local","staff@host.invalid","staff@site.test","not-an-email",""])assert.equal(accountEmailInput.safeParse(email).success,false,email);
 assert.equal(isPlaceholderAccountEmail(null),true);assert.equal(isPlaceholderAccountEmail("admin@system.local"),true);assert.equal(isPlaceholderAccountEmail("staff@gmail.com"),false);
 assert.equal(optionalAccountEmail.parse("admin@system.local"),"admin@system.local","legacy unchanged values remain readable for safe updates");
});
