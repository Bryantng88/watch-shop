import test from "node:test";
import assert from "node:assert/strict";
import {isPersonalVaultConversation,personalVaultConversationKey} from "./personal-vault-conversation";
const own={kind:"DIRECT",key:personalVaultConversationKey("alice"),createdByUserId:"alice",firstUserId:"alice",secondUserId:"alice"};
test("vault identity requires the reserved key and the same creator/owner in both participant slots",()=>{
 assert.equal(isPersonalVaultConversation(own),true);
 for(const patch of [{key:"DIRECT:alice:alice"},{key:"VAULT:bob"},{createdByUserId:"bob"},{createdByUserId:null},{secondUserId:"bob"},{firstUserId:null},{kind:"COMMON"}])assert.equal(isPersonalVaultConversation({...own,...patch}),false);
 assert.equal(isPersonalVaultConversation({kind:"DIRECT",key:"DIRECT:alice:bob",createdByUserId:null,firstUserId:"alice",secondUserId:"bob"}),false);
});
