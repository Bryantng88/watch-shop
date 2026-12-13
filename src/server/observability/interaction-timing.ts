/** Bounded, fixed labels only; no task titles, IDs, users, payloads or DB URLs. */
export async function measureInteraction<T>(phase:"personal-work.detail"|"personal-work.update"|"personal-work.receipts",work:()=>Promise<T>):Promise<T>{
 const start=performance.now();let outcome:"ok"|"error"="ok";
 try{return await work();}catch(error){outcome="error";throw error;}
 finally{const elapsedMs=Math.round(performance.now()-start);if(elapsedMs>=1000)console.warn("[interaction-latency]",{phase,elapsedMs,outcome});}
}
