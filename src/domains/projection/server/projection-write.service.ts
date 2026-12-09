import {Prisma} from '@prisma/client';
import type {DB} from '@/server/db/client';

/** Publish a projection change atomically. Readers retain the old committed rows
 * until commit; failures roll back deletes and writes together. The key lock
 * orders event writers and full repairs, including writers in other processes.
 */
export async function atomicProjectionUpdate<T>(db:DB,key:string,write:(tx:DB)=>Promise<T>):Promise<T>{
 const run=async(tx:DB)=>{
  await tx.$executeRaw(Prisma.sql`SELECT pg_advisory_xact_lock(183731,hashtext(${key}))`);
  return write(tx);
 };
 if('$transaction' in db)return db.$transaction(run,{maxWait:10_000,timeout:120_000});
 return run(db);
}
