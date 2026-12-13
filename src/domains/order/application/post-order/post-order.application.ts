import { postOneOrder, postOrders } from "../../server";

export async function postOrderApplication(orderId: string, runtime:{deferConsumers?:(work:()=>Promise<void>)=>void}={}) {
  return postOneOrder(orderId,runtime);
}

export async function bulkPostOrdersApplication(orderIds: string[], runtime:{deferConsumers?:(work:()=>Promise<void>)=>void}={}) {
  return postOrders(orderIds,runtime);
}
