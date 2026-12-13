export type CommittedConsumerPolicy={deferConsumers?:(work:()=>Promise<void>)=>void;consumerMode?:"inline"|"worker"};
export async function dispatchCommittedConsumers(options:CommittedConsumerPolicy,drain:()=>Promise<void>){
 if(options.deferConsumers){
  try{options.deferConsumers(drain);}
  catch{console.error("[business-event] scheduler unavailable; durable worker will retry");}
 }else if(options.consumerMode==="inline")await drain();
 // Omitted scheduler and explicit worker both leave durable deliveries for recovery.
}
