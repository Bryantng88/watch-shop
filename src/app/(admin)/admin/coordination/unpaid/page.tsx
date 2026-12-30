import { notFound,redirect } from "next/navigation";
import { authorizePaymentOwner } from "@/domains/payment/server/payment-access.service";
import {isUnpaidArea} from "@/domains/shared/ui/navigation/operations-navigation";
import UnpaidCasesWorkspace from "@/domains/payment/ui/UnpaidCasesWorkspace";
import {UNPAID_CASE_SCOPES} from "@/domains/payment/shared/unpaid-cases";

export default async function UnpaidCasesPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const params=await searchParams;
  const area=Array.isArray(params.area)?params.area[0]:params.area;
  if(!isUnpaidArea(area))notFound();
  const access=await authorizePaymentOwner(UNPAID_CASE_SCOPES[area],"VIEW");
  if(!access.ok)redirect(access.status===401?"/login":"/403");
  return <UnpaidCasesWorkspace area={area}/>;
}
