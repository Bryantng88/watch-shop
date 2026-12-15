/* eslint-disable @typescript-eslint/no-require-imports -- Isolated S3 adapter verification. */
const assert = require('node:assert/strict');
const {test, before} = require('node:test');
const {Readable} = require('node:stream');
const path = require('node:path');
const Module = require('node:module');
const esbuild = require('esbuild');
let bundled;
before(async () => {
  const result = await esbuild.build({
    entryPoints: ['src/domains/media/storage/s3-media-storage.adapter.ts'], bundle: true, platform: 'node', format: 'cjs', write: false,
    external: ['@aws-sdk/client-s3', '@aws-sdk/s3-request-presigner'],
    plugins: [{name:'storage-client',setup(build){
      build.onResolve({filter:/^@\/server\/s3$/},()=>({path:'s3',namespace:'fixture'}));
      build.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:'export const s3 = globalThis.__mediaStorageFixture; export const S3_BUCKET = "fixture";',loader:'js'}));
    }}],
  });
  bundled = result.outputFiles[0].text;
});
function fixture({copyError = 'InvalidURI', status = 400, putError = false, mismatch = false} = {}) {
  const source = 'media/men/inline/Untitledâs hình.png', destination = 'media/objects/fixture/original/Untitledâs hình.png';
  const bytes = Buffer.from('original PNG fixture bytes');
  const files = new Map([[source, bytes]]), calls = [];
  let stream, upload;
  const client = {send: async command => {
    const name = command.constructor.name, input = command.input;
    calls.push({name,key:input.Key});
    if (name === 'HeadObjectCommand') {
      if (!files.has(input.Key)) throw Object.assign(Error('missing'),{name:'NotFound',$metadata:{httpStatusCode:404}});
      return {ContentLength:files.get(input.Key).length,ContentType:'image/png',ETag:'"fixture-etag"'};
    }
    if (name === 'CopyObjectCommand') {
      if (copyError) throw Object.assign(Error(copyError),{name:copyError,$metadata:{httpStatusCode:status}});
      files.set(destination,Buffer.from(bytes)); return {};
    }
    if (name === 'GetObjectCommand') {
      stream = Readable.from([bytes]);
      return {Body:stream,ContentLength:bytes.length,ContentType:'image/png',CacheControl:'private',Metadata:{fixture:'preserved'}};
    }
    if (name === 'PutObjectCommand') {
      upload = input;
      if (putError) throw Error('upload failed');
      const chunks=[]; for await (const chunk of input.Body) chunks.push(Buffer.from(chunk));
      const result=Buffer.concat(chunks); files.set(input.Key,mismatch?result.subarray(1):result); return {};
    }
    if (name === 'DeleteObjectCommand') {files.delete(input.Key);return {};}
    throw Error('Unexpected command '+name);
  }};
  globalThis.__mediaStorageFixture = client;
  const file=path.resolve('media-storage-fixture.cjs'),mod=new Module(file,module);
  mod.filename=file; mod.paths=Module._nodeModulePaths(process.cwd()); mod._compile(bundled,file);
  delete globalThis.__mediaStorageFixture;
  return {storage:new mod.exports.S3MediaStorage(),source,destination,bytes,files,calls,get stream(){return stream;},get upload(){return upload;}};
}
test('InvalidURI copies Unicode source bytes and metadata without deleting source',async()=>{
  const f=fixture();await f.storage.copy(f.source,f.destination);
  assert.deepEqual(f.files.get(f.destination),f.bytes);assert(f.files.has(f.source));
  assert.equal(f.upload.ContentLength,f.bytes.length);assert.equal(f.upload.ContentType,'image/png');
  assert.equal(f.upload.CacheControl,'private');assert.deepEqual(f.upload.Metadata,{fixture:'preserved'});
  assert(f.stream.destroyed);assert(!f.calls.some(c=>c.name==='DeleteObjectCommand'));
});
test('move deletes source only after streamed upload and destination verification',async()=>{
  const f=fixture();await f.storage.move({sourceKey:f.source,destinationKey:f.destination});
  assert(!f.files.has(f.source));assert.deepEqual(f.files.get(f.destination),f.bytes);
  const put=f.calls.findIndex(c=>c.name==='PutObjectCommand'),verified=f.calls.findIndex(c=>c.name==='HeadObjectCommand'&&c.key===f.destination),del=f.calls.findIndex(c=>c.name==='DeleteObjectCommand');
  assert(put<verified&&verified<del);
});
test('upload failure preserves source and closes its stream',async()=>{
  const f=fixture({putError:true});await assert.rejects(()=>f.storage.move({sourceKey:f.source,destinationKey:f.destination}),/upload failed/);
  assert(f.files.has(f.source));assert(f.stream.destroyed);assert(!f.calls.some(c=>c.name==='DeleteObjectCommand'));
});
test('size mismatch preserves source instead of completing move',async()=>{
  const f=fixture({mismatch:true});await assert.rejects(()=>f.storage.move({sourceKey:f.source,destinationKey:f.destination}),/size mismatch/);
  assert(f.files.has(f.source));assert(!f.calls.some(c=>c.name==='DeleteObjectCommand'));
});
test('normal server copy keeps the efficient existing path',async()=>{
  const f=fixture({copyError:null});await f.storage.copy(f.source,f.destination);
  assert(!f.calls.some(c=>['GetObjectCommand','PutObjectCommand'].includes(c.name)));
});
for(const [copyError,status] of [['AccessDenied',403],['InternalError',500],['InvalidURI',500]]){
  test(`${copyError} ${status} never falls back or deletes source`,async()=>{
    const f=fixture({copyError,status});await assert.rejects(()=>f.storage.move({sourceKey:f.source,destinationKey:f.destination}));
    assert(f.files.has(f.source));assert(!f.calls.some(c=>['GetObjectCommand','PutObjectCommand','DeleteObjectCommand'].includes(c.name)));
  });
}
