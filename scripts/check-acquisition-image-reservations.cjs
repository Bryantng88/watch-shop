/* eslint-disable @typescript-eslint/no-require-imports -- Isolated repository contract test. */
const assert=require('node:assert/strict');
const esbuild=require('esbuild');
const Module=require('node:module');
(async()=>{
 const result=await esbuild.build({entryPoints:['src/domains/acquisition/server/acquisition-image-reservation.ts'],bundle:true,platform:'node',format:'cjs',write:false,plugins:[{name:'database-port',setup(b){b.onResolve({filter:/^@\/server\/db\/client$/},()=>({path:'db',namespace:'port'}));b.onLoad({filter:/.*/,namespace:'port'},()=>({contents:'export const prisma = {};',loader:'js'}));}}]});
 const mod=new Module('reservation-fixture');mod._compile(result.outputFiles[0].text,'reservation-fixture.cjs');
 const {reservedAcquisitionImageKeys,assertAcquisitionImageReservations}=mod.exports;
 const image=key=>JSON.stringify({aiMeta:{images:[{key}]}});
 let rows=[{id:'a',status:'DRAFT',description:image('media/men/inline/a.jpg')},{id:'b',status:'DRAFT',description:image('media/men/inline/b.jpg')}];const calls=[];
 const db={$executeRaw:async()=>{calls.push('lock');},acquisitionItem:{findMany:async({where})=>{calls.push('read');return rows.filter(row=>where.acquisitionId?row.id===where.acquisitionId:row.status===where.acquisition.accquisitionStt&&row.id!==where.acquisition.id?.not);}}};
 assert.deepEqual([...await reservedAcquisitionImageKeys(undefined,db)].sort(),['media/men/inline/a.jpg','media/men/inline/b.jpg']);
 assert.deepEqual([...await reservedAcquisitionImageKeys('a',db)],['media/men/inline/b.jpg']);
 calls.length=0;await assertAcquisitionImageReservations(db,'a');assert.equal(calls[0],'lock');
 rows[1].description=image('media/men/inline/a.jpg');await assert.rejects(()=>assertAcquisitionImageReservations(db,'a'),/Ảnh đã được giữ/);
 rows[1].status='CANCELED';await assertAcquisitionImageReservations(db,'a');
 rows[1].status='DRAFT';rows[1].description='';await assertAcquisitionImageReservations(db,'a');
 rows[0].description=JSON.stringify({aiMeta:{images:[{key:'same.jpg'},{key:'same.jpg'}]}});await assert.rejects(()=>assertAcquisitionImageReservations(db,'a'),/Ảnh đã được giữ/);
 console.log('PASS image reservation contracts: existing drafts, owner exception, conflicting save, cancellation/removal release, duplicate lines and lock-before-read. Mock database; real concurrent DB verification remains required.');
})().catch(error=>{console.error(error);process.exitCode=1;});
