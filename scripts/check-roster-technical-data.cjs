/* eslint-disable @typescript-eslint/no-require-imports -- Exercise real directory queries and roster policy with isolated storage ports. */
const assert = require('node:assert/strict');
const vm = require('node:vm');
const {build} = require('esbuild');

async function load(entry, ports = {}) {
  const bundle = await build({entryPoints:[entry],bundle:true,write:false,format:'cjs',platform:'node',packages:'external',plugins:[{
    name:'storage-ports',setup(builder) {
      builder.onResolve({filter:/.*/},args=>ports[args.path] ? {path:args.path,namespace:'port'} : undefined);
      builder.onLoad({filter:/.*/,namespace:'port'},args=>({contents:ports[args.path],loader:'ts'}));
    },
  }]});
  const loaded = {exports:{}};
  vm.runInNewContext(bundle.outputFiles[0].text,{module:loaded,exports:loaded.exports,require,globalThis,console,URLSearchParams,Date});
  return loaded.exports;
}

(async()=>{
  const filters = await load('src/domains/user/shared/user-list-filter.ts');
  for(const value of [undefined,null,'','unexpected',['ALL']]) assert.equal(filters.userListStatus(value),'ACTIVE');
  const calls = [];
  globalThis.rosterTestDB = {user:{
    findMany:async query=>{calls.push(['items',query]);return [];},
    count:async query=>{calls.push(['total',query]);return 0;},
  }};
  const repo = await load('src/app/(admin)/admin/users/_server/user.repo.ts',{
    '@/server/db/client':'export const prisma=globalThis.rosterTestDB;',
  });
  for(const [status,expected] of [[undefined,true],['ACTIVE',true],['INACTIVE',false],['ALL',undefined]]) {
    calls.length = 0;
    await repo.getUserListRepo({skip:25,take:25,q:'Ngân',status});
    assert.equal(calls.length,2);
    assert.deepEqual(calls[0][1].where,calls[1][1].where,'row and total filters match');
    assert.equal(calls[0][1].where.isActive,expected);
    assert.equal(calls[0][1].where.OR[3].name.contains,'Ngân','status does not replace name/email/role search');
    assert.equal(calls[0][1].skip,25);
  }
  delete globalThis.rosterTestDB;

  const {chatRosterPeople} = await load('src/domains/internal-chat/shared/chat-roster.ts');
  const self={id:'self',name:'Long',active:true},active={id:'active',name:'Đạt',active:true},locked={id:'locked',name:'Nhân viên',active:false};
  const rooms=[{id:'history',kind:'DIRECT',other:locked,lastMessage:null,unreadCount:2},{id:'active-dm',kind:'DIRECT',other:{...active,active:false},unreadCount:3}];
  const roster=chatRosterPeople([self,active],rooms,'self');
  assert.equal(roster.active.length,1);
  assert.equal(roster.active[0].id,'active','current staff metadata wins');
  assert.equal(roster.historical.length,1);
  assert.equal(roster.historical[0].id,'locked');
  assert.equal(roster.historicalUnread,2,'the history entry retains unread visibility without counting active peers');
  assert.equal(roster.all.length,3,'historical people remain available for opening existing messages');
  assert.equal(rooms[0].other.active,false,'visibility never activates an account');
  assert.equal(rooms[0].lastMessage,null,'empty legacy DM does not pollute the active roster');

  const {technicalCaseSearch} = await load('src/domains/service/shared/technical-case-search.ts');
  assert.equal(technicalCaseSearch({}).state.scope,'ALL');
  assert.equal(technicalCaseSearch({view:'IN_PROGRESS'}).state.scope,'PROCESSING');
  assert.equal(technicalCaseSearch({view:'READY'}).state.scope,'INSPECT');
  assert.equal(technicalCaseSearch({view:'DONE'}).state.scope,'DONE');
  const search=technicalCaseSearch({scope:'INSPECT',view:'DONE',q:[' Seiko ','ignored'],page:'-1',sort:'unexpected',doneRange:'ALL'});
  assert.equal(search.state.scope,'INSPECT');assert.equal(search.q,'Seiko');assert.equal(search.state.page,1);assert.equal(search.state.sort,'PRIORITY');assert.equal(search.doneRange,'ALL');
  console.log('PASS directory query/count filters, inactive history separation, current roster precedence, no activation/deletion, and mobile legacy filter normalization');
})().catch(error=>{console.error(error);process.exitCode=1;});
