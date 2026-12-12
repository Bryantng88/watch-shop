import assert from "node:assert/strict";
import {randomUUID} from "node:crypto";
import {PrismaClient} from "@prisma/client";
import {assertAcquisitionImageReservations,reservedAcquisitionImageKeys} from "../src/domains/acquisition/server/acquisition-image-reservation";
const url=new URL(process.env.DATABASE_URL||"");
assert(["localhost","127.0.0.1"].includes(url.hostname)&&url.pathname==="/vendor_technical_test","Isolated CI database required");
async function main(){
const db=new PrismaClient(),prefix=randomUUID(),ids=[`${prefix}-a`,`${prefix}-b`],key=`media/men/inline/${prefix}.jpg`;
const description=JSON.stringify({aiMeta:{images:[{key}]}});
try{
 await db.acquisition.createMany({data:ids.map(id=>({id,acquiredAt:new Date()}))});
 // Both transactions insert before validating, as the real create/edit use cases do.
 let ready!:()=>void,release!:()=>void;const firstReady=new Promise<void>(r=>ready=r),hold=new Promise<void>(r=>release=r);
 const first=db.$transaction(async tx=>{await tx.acquisitionItem.create({data:{acquisitionId:ids[0],productTitle:"A",description}});await assertAcquisitionImageReservations(tx,ids[0]);ready();await hold;},{timeout:10000});
 await firstReady;
 const second=db.$transaction(async tx=>{await tx.acquisitionItem.create({data:{acquisitionId:ids[1],productTitle:"B",description}});await assertAcquisitionImageReservations(tx,ids[1]);},{timeout:10000});
 release();const outcomes=await Promise.allSettled([first,second]);assert.equal(outcomes[0].status,"fulfilled");assert.equal(outcomes[1].status,"rejected");
 assert.equal(await db.acquisitionItem.count({where:{acquisitionId:ids[1]}}),0,"conflict rolls back inserted item");
 assert((await reservedAcquisitionImageKeys(undefined,db)).has(key));assert(!(await reservedAcquisitionImageKeys(ids[0],db)).has(key));
 await db.acquisition.update({where:{id:ids[0]},data:{accquisitionStt:"CANCELED"}});assert(!(await reservedAcquisitionImageKeys(undefined,db)).has(key));
 await db.acquisition.update({where:{id:ids[0]},data:{accquisitionStt:"DRAFT"}});await db.acquisitionItem.updateMany({where:{acquisitionId:ids[0]},data:{description:null}});assert(!(await reservedAcquisitionImageKeys(undefined,db)).has(key));
 console.log("PASS PostgreSQL image reservations: concurrent create rollback, current-owner visibility, cancellation and image removal release");
}finally{await db.acquisition.deleteMany({where:{id:{in:ids}}});await db.$disconnect();}
}
main().catch(error=>{console.error(error);process.exitCode=1;});
