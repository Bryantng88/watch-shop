import {dbOrTx,type DB} from '@/server/db/client';
import {getProjectionBuilder} from './projection.registry';
import {rebuildProjection} from './projection.runner';
import {atomicProjectionUpdate} from './projection-write.service';

export type ProjectionReadPolicy = 'REBUILD_ON_EMPTY'|'SOURCE_FALLBACK'|'LIVE_OVERLAY'|'INVALIDATE_ON_WRITE';
type Readiness={ready:boolean;rebuilt:boolean;hasRows:boolean;cached?:boolean;reason?:string};
// Cache is scoped to a client/transaction, never shared across databases.
const caches=new WeakMap<DB,Map<string,{expiresAt:number;result:Readiness}>>();
const flights=new WeakMap<DB,Map<string,Promise<Readiness>>>();

export async function ensureProjectionReady(db:DB,projectionKey:string,options:{bootstrapOnEmpty?:boolean}={}):Promise<Readiness>{
 const builder=getProjectionBuilder(projectionKey);
 if(!builder)return {ready:false,rebuilt:false,hasRows:false,reason:'PROJECTION_BUILDER_NOT_FOUND'};
 const key=`${builder.key}:${builder.version}:${options.bootstrapOnEmpty!==false}`;
 const cache=caches.get(db)??new Map();caches.set(db,cache);
 const hit=cache.get(key);
 if(hit&&hit.expiresAt>Date.now())return {...hit.result,rebuilt:false,cached:true};
 const pending=flights.get(db)??new Map();flights.set(db,pending);
 const running=pending.get(key);if(running)return running;
 const exists=async(client:DB)=>Boolean(await dbOrTx(client).projectionRecord.findFirst({where:{projectionKey:builder.key,projectionVersion:builder.version},select:{id:true}}));
 const check=async():Promise<Readiness>=>{
  if(await exists(db))return {ready:true,rebuilt:false,hasRows:true};
  if(options.bootstrapOnEmpty===false)return {ready:false,rebuilt:false,hasRows:false,reason:'PROJECTION_NOT_INITIALIZED'};
  // Recheck after the cross-process lock: another worker may have completed
  // the bootstrap while this request was waiting. Populated stores never rebuild.
  return atomicProjectionUpdate(db,builder.key,async tx=>{
   if(await exists(tx))return {ready:true,rebuilt:false,hasRows:true};
   const build=await rebuildProjection(tx,{projectionKey:builder.key});
   if(!build.ok)throw Error(build.error??build.reason??'PROJECTION_REBUILD_FAILED');
   const hasRows=await exists(tx);
   return {ready:hasRows||build.applied===0,rebuilt:true,hasRows};
  });
 };
 const promise=check().then(result=>{
  // Never publish uncommitted transaction state into a long-lived global cache.
  if('$transaction' in db)cache.set(key,{expiresAt:Date.now()+(result.ready?30_000:1_000),result});
  return result;
 }).finally(()=>pending.delete(key));
 pending.set(key,promise);return promise;
}

const sourceFlights=new WeakMap<DB,Map<string,Promise<unknown>>>();
/** Share only in-flight global source reads; never retain a stale source result. */
export function readProjectionSourceFallback<T>(db:DB,key:string,read:()=>Promise<T>):Promise<T>{
 const map=sourceFlights.get(db)??new Map<string,Promise<unknown>>();sourceFlights.set(db,map);
 const pending=map.get(key);if(pending)return pending as Promise<T>;
 const promise=Promise.resolve().then(read).finally(()=>map.delete(key));map.set(key,promise);return promise;
}
