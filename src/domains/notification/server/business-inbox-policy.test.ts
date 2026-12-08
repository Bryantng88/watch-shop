import {test} from "node:test";
import assert from "node:assert/strict";
import {BUSINESS_INBOX_EVENTS,businessInboxRecipient,paymentInboxPermissions} from "./business-inbox-policy";
import {isBusinessEventConsumerAllowed} from "@/domains/event/validator/business-event-validator";
test("business permissions use implications, not role names or unrelated views",()=>{
 assert.equal(businessInboxRecipient({roles:["ADMIN"],permissions:[]},["SERVICE_VIEW"]),true);
 assert.equal(businessInboxRecipient({roles:["SALE_ADMIN"],permissions:[]},["ORDER_VIEW"]),false);
 assert.equal(businessInboxRecipient({roles:[],permissions:["SERVICE_UPDATE"]},["SERVICE_VIEW"]),true);
 assert.equal(businessInboxRecipient({roles:[],permissions:["ORDER_VIEW"]},["SERVICE_VIEW"]),false);
 assert.equal(businessInboxRecipient({roles:[],permissions:["PAYMENT_VIEW_ALL"]},paymentInboxPermissions("SERVICE")),true);
 assert.equal(businessInboxRecipient({roles:[],permissions:["ORDER_PAYMENT_VIEW"]},paymentInboxPermissions("SERVICE")),false);
});
test("all notification milestones reach the registered consumer, ordinary saves stay quiet",()=>{
 for(const key of Object.keys(BUSINESS_INBOX_EVENTS))assert.equal(isBusinessEventConsumerAllowed(key,"notification"),true,key);
 assert.equal(BUSINESS_INBOX_EVENTS["shipment.updated"],undefined);
 assert.equal(BUSINESS_INBOX_EVENTS["watch.spec.updated"],undefined);
 for(const key of ["watch.content.approved","watch.image.approved","watch.saleStage.posted"]){
  assert.equal(BUSINESS_INBOX_EVENTS[key],undefined,key);
  assert.equal(isBusinessEventConsumerAllowed(key,"notification"),false,key);
 }
});
