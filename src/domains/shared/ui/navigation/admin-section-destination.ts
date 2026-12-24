import {productEntries,reportEntries,systemEntries} from "./section-navigation";
import {tradingEntries} from "@/domains/trading/shared/trading-navigation";
import {directoryEntries} from "@/domains/contacts/shared/directory-navigation";
type User={roles?:string[];permissions:string[]};
/** Match section index redirects using the same permission-filtered catalogs. */
export function adminSectionDestination(href:string,user:User){
 const entries=href==="/admin/products"?productEntries(user)
  :href==="/admin/trading"?tradingEntries(user)
  :href==="/admin/directory"?directoryEntries(user)
  :href==="/admin/reports"?reportEntries(user)
  :href==="/admin/system"?systemEntries(user):null;
 return entries?.[0]?.href||href;
}
