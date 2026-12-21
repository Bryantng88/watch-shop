import assert from "node:assert/strict";
import test from "node:test";
import {benAccessDraftSchema,benAccessIntent} from "./ben-access";

const sourceMessageId="11111111-1111-4111-8111-111111111111";
const cuid="c123456789012345678901234";
const intent={intent:"GRANT_BEN_ACCESS",sourceMessageId,userId:sourceMessageId};
const draft={requestId:sourceMessageId,revision:1,sourceMessageId,userId:sourceMessageId,name:"Fixture user",email:"fixture@example.com",hostname:"ben.vinticwatches.vn",snapshot:"a".repeat(64),expiresAt:"2030-01-01T00:00:00.000Z"};

test("Ben access preserves UUID and legacy CUID account IDs through intent and persisted review",()=>{
 for(const userId of [sourceMessageId,cuid]){
  assert.equal(benAccessIntent.parse({...intent,userId}).userId,userId);
  assert.equal(benAccessDraftSchema.parse({...draft,userId}).userId,userId);
 }
});

test("account ID compatibility does not admit email, batches, extra fields or non-UUID source identities",()=>{
 for(const userId of ["",cuid+" ","c123","fixture@example.com",[cuid],null]){
  assert.equal(benAccessIntent.safeParse({...intent,userId}).success,false);
  assert.equal(benAccessDraftSchema.safeParse({...draft,userId}).success,false);
 }
 assert.equal(benAccessIntent.safeParse({...intent,userId:cuid,sourceMessageId:cuid}).success,false);
 assert.equal(benAccessDraftSchema.safeParse({...draft,userId:cuid,requestId:cuid}).success,false);
 assert.equal(benAccessIntent.safeParse({...intent,userId:cuid,userIds:[cuid]}).success,false);
});
