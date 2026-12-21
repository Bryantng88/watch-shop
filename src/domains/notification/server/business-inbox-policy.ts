import {expandPermissions} from "@/server/auth/permission-implications";

export {BUSINESS_INBOX_EVENTS} from "../shared/business-events";
export function businessInboxRecipient(user:{roles:string[];permissions:string[]},permissions:string[]){
 return user.roles.includes("ADMIN")||permissions.length>0&&permissions.some(permission=>expandPermissions(user.permissions).has(permission));
}
export function paymentInboxPermissions(type:string):string[]{
 const permission:Record<string,string>={ORDER:"ORDER_PAYMENT_VIEW",ACQUISITION:"ACQUISITION_PAYMENT_VIEW",SERVICE:"SERVICE_PAYMENT_VIEW",SHIPMENT:"SHIPMENT_PAYMENT_VIEW"};
 return permission[type]?[permission[type]]:["PAYMENT_VIEW_ALL"];
}
