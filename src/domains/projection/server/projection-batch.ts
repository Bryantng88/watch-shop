/** Run entity updates first, then each opted-in global summary once per claimed batch.
 * A delivery may only be acknowledged after every summary it requires succeeds.
 */
export async function buildProjectionBatch<Row>(rows: Row[], input: {
  concurrency: number;
  summaryKeys: (row: Row) => string[];
  build: (row: Row, options: {skipProjectionKeys?: string[]; onlyProjectionKeys?: string[]}) => Promise<void>;
}) {
  const failures = new Map<Row, unknown>();
  const keys = new Map(rows.map(row=>[row,[...new Set(input.summaryKeys(row))]]));
  for(let offset=0;offset<rows.length;offset+=input.concurrency){
    await Promise.all(rows.slice(offset,offset+input.concurrency).map(async row=>{
      try {await input.build(row,{skipProjectionKeys:keys.get(row)});}
      catch(error){failures.set(row,error);}
    }));
  }
  const summaries=new Map<string,Row[]>();
  for(const row of rows)if(!failures.has(row))for(const key of keys.get(row)??[]){
    const group=summaries.get(key)??[];group.push(row);summaries.set(key,group);
  }
  // Summary builders read current committed source state after all entity builders.
  // Sequential global builds also avoid competing for the same database pool.
  for(const [key,group] of summaries){
    try {await input.build(group[group.length-1],{onlyProjectionKeys:[key]});}
    catch(error){for(const row of group)failures.set(row,error);}
  }
  return failures;
}
