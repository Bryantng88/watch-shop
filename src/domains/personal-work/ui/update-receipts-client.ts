import type { WorkUpdateReceipt } from "../shared/update-views";

type Input = {taskItemId:string; activityIds:string[]; markViewed:boolean};
type Transport = (input:Input) => Promise<WorkUpdateReceipt[]>;
/** One bounded request per work/mode/window, independent of Next's mutation queue. */
export function createReceiptBatcher(send:Transport, delay=40) {
  type Waiter = {id:string; resolve:(rows:WorkUpdateReceipt[])=>void; reject:(error:unknown)=>void};
  const pending = new Map<string,{input:Input; waiters:Waiter[]}>();
  return (taskItemId:string, activityId:string, markViewed=false) => new Promise<WorkUpdateReceipt[]>((resolve,reject)=>{
    const key=JSON.stringify([taskItemId,markViewed]);
    let batch=pending.get(key);
    if(!batch){
      batch={input:{taskItemId,activityIds:[],markViewed},waiters:[]}; pending.set(key,batch);
      setTimeout(()=>{
        pending.delete(key);
        const group=batch!;
        void (async()=>{
          // Sequential chunks bound both payload and connection pressure.
          for(let offset=0;offset<group.input.activityIds.length;offset+=30){
            const ids=group.input.activityIds.slice(offset,offset+30);
            const waiters=group.waiters.filter(w=>ids.includes(w.id));
            try {const rows=await send({...group.input,activityIds:ids}); for(const w of waiters)w.resolve(rows.filter(row=>row.activityId===w.id));}
            catch(error){for(const w of waiters)w.reject(error);}
          }
        })();
      },delay);
    }
    if(!batch.input.activityIds.includes(activityId))batch.input.activityIds.push(activityId);
    batch.waiters.push({id:activityId,resolve,reject});
  });
}
export const loadUpdateReceipt = createReceiptBatcher(async input => {
  const response=await fetch("/api/admin/personal-work/update-receipts",{
    method:"POST", credentials:"same-origin", cache:"no-store",
    headers:{"Content-Type":"application/json"}, body:JSON.stringify(input), signal:AbortSignal.timeout(15000),
  });
  if(!response.ok)throw new Error("Chưa tải được trạng thái xem.");
  return (await response.json()).receipts as WorkUpdateReceipt[];
});
