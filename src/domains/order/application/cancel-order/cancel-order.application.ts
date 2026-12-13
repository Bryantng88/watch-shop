import { cancelOrder } from "../../server";

export async function cancelOrderApplication(input: { id: string; reason?: string | null }, runtime:{deferConsumers?:(work:()=>Promise<void>)=>void}={}) {
  return cancelOrder(input,runtime);
}
