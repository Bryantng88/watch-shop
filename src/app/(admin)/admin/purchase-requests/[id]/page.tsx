import { redirect } from "next/navigation";
import { purchaseRequestWorkId } from "@/domains/personal-work/shared/purchase-request-work";
export default async function PurchaseRequestWorkLink({params}:{params:Promise<{id:string}>}) {redirect(`/admin/personal-work?item=${purchaseRequestWorkId((await params).id)}`);}
