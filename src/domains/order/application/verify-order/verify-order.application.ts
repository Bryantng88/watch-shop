import { verifyOrder } from "../../server";

export async function verifyOrderApplication(input: { id: string; status: "VERIFIED" | "REJECTED" }, runtime:{deferConsumers?:(work:()=>Promise<void>)=>void}={}) {
  return verifyOrder(input,runtime);
}
