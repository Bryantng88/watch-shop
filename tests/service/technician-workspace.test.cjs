const { test } = require("node:test");
const assert = require("node:assert/strict");
const esbuild = require("esbuild");
const vm = require("node:vm");
async function fixture(options = {}) {
  const state = {
    vendorRoots:options.vendorRoots||[],rows:options.rows||[],vendors:options.vendors||[],
    assessment:{id:"assessment",serviceRequestId:"sr1",conclusion:"old note"},
    permission: [],
    events: [],
    writes: [],
    refresh: [],
    denied: options.denied ?? false,
    issue: {
      updatedAt: new Date("2026-11-14T01:00:00Z"),
      executionStatus: "IN_PROGRESS",
      isConfirmed: true,
      area: "MOVEMENT",
      ...options.issue,
    },
  };
  const bundled = await esbuild.build({
    stdin: {
      contents: `export * from './src/domains/service/server/technician/technician-workspace.actions';export * from './src/domains/service/server/technician/technician-workspace.query';export * from './src/domains/service/shared/technician-workspace';`,
      loader: "ts",
      resolveDir: process.cwd(),
    },
    bundle: true,
    platform: "node",
    format: "cjs",
    write: false,
    plugins: [
      {
        name: "boundaries",
        setup(build) {
          build.onResolve(
            {
              filter:
                /^(next\/server|next\/cache|@\/server\/db\/client|@\/server\/auth\/requirePermission|\.\.\/issue-board)$/,
            },
            (args) => ({ path: args.path, namespace: "boundaries" }),
          );
          build.onLoad({ filter: /.*/, namespace: "boundaries" }, (args) => ({
            contents:
              args.path === "next/server"
                ? 'export const after=(work)=>globalThis.__state.events.push("deferred");'
                : args.path === "next/cache"
                  ? "export const revalidatePath=path=>globalThis.__state.refresh.push(path);"
                  : args.path.includes("requirePermission")
                    ? 'export async function requirePermission(permission){globalThis.__state.permission.push(permission);if(globalThis.__state.denied)throw Error("denied");return {id:"trusted-actor",name:"Technician",roles:["TECHNICIAN"],permissions:["SERVICE_VIEW","SERVICE_UPDATE"]}}'
                    : args.path.includes("db/client")
                      ? `const tx={user:{async findMany(){return []}},technicalAssessment:{async findUnique(){return globalThis.__state.assessment},async updateMany(args){const state=globalThis.__state;state.events.push('case-note');const row=state.assessment,where=args.where;if(where.id!==row.id||where.serviceRequestId!==row.serviceRequestId||('conclusion' in where?where.conclusion!==row.conclusion:row.conclusion!==null&&row.conclusion!==''))return {count:0};state.assessment={...row,...args.data};return {count:1}}},async $queryRaw(){globalThis.__state.events.push('lock')},technicalIssue:{async findUnique(){globalThis.__state.events.push('read');return globalThis.__state.issue},async count(args){globalThis.__state.events.push(args);return 0},async findMany(args){globalThis.__state.events.push(args);return args.where.vendorReportParentId===null?globalThis.__state.vendorRoots:globalThis.__state.rows}},technicalDetailCatalog:{async findFirst(args){return args.where.id==='missing'?null:{id:args.where.id,area:'MOVEMENT',name:'Lau dầu'}},async findMany(){return []}},vendor:{async findMany(){return globalThis.__state.vendors}}};export const prisma={...tx,async $transaction(fn){globalThis.__state.events.push('transaction');return fn(tx)}};`
                      : `async function write(name,input,tx){if(!tx)throw Error('missing transaction');globalThis.__state.writes.push({name,input});globalThis.__state.issue={...globalThis.__state.issue,executionStatus:name==='complete'?'DONE':name==='start'?'IN_PROGRESS':name==='confirm'?'CONFIRMED':globalThis.__state.issue.executionStatus,updatedAt:new Date('2026-11-14T02:00:00Z')};}export const createTechnicalIssue=async i=>{globalThis.__state.writes.push({name:'create',input:i});return {id:'new-ti'}};export const confirmTechnicalIssue=(i,t)=>write('confirm',i,t);export const startTechnicalIssue=(i,t)=>write('start',i,t);export const completeTechnicalIssue=(i,t)=>write('complete',i,t);export const updateTechnicalIssue=(i,t)=>write('note',i,t);`,
          }));
        },
      },
    ],
  });
  const module = { exports: {} };
  vm.runInNewContext(bundled.outputFiles[0].text, {
    module,
    exports: module.exports,
    require,
    Date,
    URLSearchParams,
    __state: state,
  });
  return { state, api: module.exports };
}
const command = {
  id: "fixture",
  version: "2026-11-14T01:00:00.000Z",
  action: "complete",
  actualCost: 750000,
  resolutionNote: "Đã bảo dưỡng",
};
test("permission denial and malformed commands have no reads/writes", async () => {
  const denied = await fixture({ denied: true });
  await assert.rejects(denied.api.updateTechnicianIssue(command), /denied/);
  assert.deepEqual(denied.state.events, []);
  assert.deepEqual(denied.state.writes, []);
  const malformed = await fixture();
  assert.equal(
    (
      await malformed.api.updateTechnicianIssue({
        ...command,
        actorId: "forged",
      })
    ).ok,
    false,
  );
  assert.equal(
    (await malformed.api.updateTechnicianIssue({ ...command, actualCost: -1 }))
      .ok,
    false,
  );
  assert.deepEqual(malformed.state.events, []);
});
test("locked completion uses authenticated actor and original amount, and cannot replay", async () => {
  const { api, state } = await fixture();
  assert.equal((await api.updateTechnicianIssue(command)).ok, true);
  assert.deepEqual(state.events.slice(0, 3), ["transaction", "lock", "read"]);
  assert.equal(state.writes[0].input.actorId, "trusted-actor");
  assert.equal(state.writes[0].input.actualCost, 750000);
  assert.equal((await api.updateTechnicianIssue(command)).ok, false);
  assert.equal(state.writes.length, 1);
  assert.ok(state.refresh.includes("/admin/services/technician"));
});
test("stale, ended and invalid-stage commands do not call lifecycle writes", async () => {
  for (const issue of [
    { updatedAt: new Date("2026-11-14T02:00:00Z") },
    { executionStatus: "CANCELED" },
    { executionStatus: "DONE" },
    { executionStatus: "OPEN", isConfirmed: false },
  ]) {
    const { api, state } = await fixture({ issue });
    assert.equal((await api.updateTechnicianIssue(command)).ok, false);
    assert.equal(state.writes.length, 0);
  }
});
test("start passes mandatory technical inputs in transaction; note cannot overwrite other fields", async () => {
  const { api, state } = await fixture({
    issue: { executionStatus: "CONFIRMED" },
  });
  assert.equal(
    (
      await api.updateTechnicianIssue({
        id: command.id,
        version: command.version,
        action: "start",
        technicalDetailCatalogId: "catalog",
        expectedWorkingDays: 3,
        actionMode: "INTERNAL",
        vendorId: null,
        replacementPartCodes: [],
        startedNote: "Kiểm tra",
      })
    ).ok,
    true,
  );
  assert.equal(state.writes[0].input.expectedWorkingDays, 3);
  assert.equal(state.writes[0].input.technicalArea, "MOVEMENT");
  const note = await fixture();
  assert.equal(
    (
      await note.api.updateTechnicianIssue({
        id: command.id,
        version: command.version,
        action: "note",
        note: "Ghi chú mới",
      })
    ).ok,
    true,
  );
  assert.equal(note.state.writes[0].input.vendorId, undefined);
  assert.equal(note.state.writes[0].input.note, "Ghi chú mới");
});
test("all-issue workspace keeps server pagination bounded and has no technician ownership restriction", async () => {
  const { api, state } = await fixture();
  const parsed = api.technicianSearch({
    view: "ALL",
    page: "999999999999",
    q: "a".repeat(200),
  });
  assert.equal(parsed.q.length, 150);
  assert.equal(parsed.page, 10000);
  const result = await api.getTechnicianWorkspace({
    q: "Seiko",
    view: "ALL",
    page: 50,
  });
  assert.equal(result.page, 1);
  assert.equal(result.canUpdate, true);
  assert.equal(state.permission[0], "SERVICE_VIEW");
  const query = state.events.find(
    (event) => event && typeof event === "object" && event.take,
  );
  assert.equal(query.take, 25);
  assert.equal(query.skip, 0);
  assert.ok(!JSON.stringify(query.where).includes("technicianId"));
  assert.ok(JSON.stringify(query.where).includes("Seiko"));
});

test("edited notes travel atomically with a completion command", async () => {
  const { api, state } = await fixture();
  assert.equal(
    (
      await api.updateTechnicianIssue({
        ...command,
        note: "Ghi chú cùng thao tác",
      })
    ).ok,
    true,
  );
  assert.deepEqual(
    state.writes.map((write) => write.name),
    ["note", "complete"],
  );
  assert.equal(state.writes[0].input.note, "Ghi chú cùng thao tác");
  assert.equal(
    (
      await api.updateTechnicianIssue({
        ...command,
        note: "Ghi chú cùng thao tác",
      })
    ).ok,
    false,
  );
  assert.equal(state.writes.length, 2);
});

test("classify and start reuse one locked transaction, with no separate READY step or replay", async () => {
 const {api,state}=await fixture({issue:{executionStatus:"OPEN",isConfirmed:false}});
 const input={id:command.id,version:command.version,action:"start",classifyAndStart:true,technicalDetailCatalogId:"catalog",expectedWorkingDays:3,actionMode:"INTERNAL",vendorId:null,replacementPartCodes:[],startedNote:""};
 assert.equal((await api.updateTechnicianIssue(input)).ok,true);
 assert.deepEqual(state.writes.map(x=>x.name),["confirm","start"]);
 assert.equal(state.events.filter(x=>x==="transaction").length,1);
 assert.equal(state.issue.executionStatus,"IN_PROGRESS");
 assert.equal(state.writes[1].input.actorId,"trusted-actor");
 assert.equal((await api.updateTechnicianIssue(input)).ok,false);
 assert.equal(state.writes.length,2);
 const legacy=await fixture({issue:{executionStatus:"CONFIRMED",isConfirmed:true}});
 assert.equal((await legacy.api.updateTechnicianIssue(input)).ok,true);
 assert.deepEqual(legacy.state.writes.map(x=>x.name),["start"]);
 const invalid=await fixture({issue:{executionStatus:"OPEN",isConfirmed:false}});
 assert.equal((await invalid.api.updateTechnicianIssue({...input,technicalDetailCatalogId:""})).ok,false);
 assert.equal(invalid.state.writes.length,0);
});

test("overall technical note requires permission, is shared by SR and rejects stale replacement",async()=>{
 const {api,state}=await fixture();
 const input={assessmentId:"assessment",serviceRequestId:"sr1",originalNote:"old note",note:"  General technical note  "};
 assert.equal((await api.updateTechnicalCaseNote(input)).ok,true);
 assert.equal(state.assessment.conclusion,"General technical note");
 assert.equal(state.issue.executionStatus,"IN_PROGRESS");
 assert.equal((await api.updateTechnicalCaseNote({...input,note:"stale overwrite"})).ok,false);
 assert.equal(state.assessment.conclusion,"General technical note");
 assert.equal((await api.updateTechnicalCaseNote({...input,serviceRequestId:"other-sr"})).ok,false);
 assert.equal((await api.updateTechnicalCaseNote({...input,note:"x".repeat(4001)})).ok,false);
 const denied=await fixture({denied:true});await assert.rejects(denied.api.updateTechnicalCaseNote(input),/denied/);assert.equal(denied.state.assessment.conclusion,"old note");
});

test("add case item uses canonical creation, active catalog, target SR and authenticated actor",async()=>{
 const {api,state}=await fixture();const input={serviceRequestId:"sr1",technicalDetailCatalogId:"oil",request:"Kiểm tra thêm"};
 const result=await api.createTechnicalCaseItem(input);assert.equal(result.ok,true);assert.equal(result.id,"new-ti");
 assert.equal(state.writes[0].name,"create");assert.equal(state.writes[0].input.serviceRequestId,"sr1");assert.equal(state.writes[0].input.technicalDetailCatalogId,"oil");assert.equal(state.writes[0].input.summary,"Lau dầu");assert.equal(state.writes[0].input.actorUserId,"trusted-actor");
 assert.equal((await api.createTechnicalCaseItem({...input,technicalDetailCatalogId:"missing"})).ok,false);assert.equal((await api.createTechnicalCaseItem({...input,actorUserId:"forged"})).ok,false);assert.equal(state.writes.length,1);
 const denied=await fixture({denied:true});await assert.rejects(denied.api.createTechnicalCaseItem(input),/denied/);assert.equal(denied.state.writes.length,0);
});

test("case vendor reports use all SR roots and each TI keeps only its own line price/status",async()=>{
 const root={id:"root",vendorNameSnap:"Tí"};
 const row={id:"oil",summary:"Lau dầu",vendorId:"v1",vendorNameSnap:"Tí",updatedAt:new Date(command.version),executionStatus:"IN_PROGRESS",isConfirmed:true,actionMode:"VENDOR",actualCost:null,estimatedCost:null,vendorReports:[],vendorWorkLines:[{cost:700000,completedAt:new Date(),report:{vendorId:"v1",technicalIssueId:"root"}}],serviceRequest:{id:"sr1",refNo:"SR1",product:null}};
 const {api,state}=await fixture({rows:[row],vendorRoots:[root]});const data=await api.getTechnicianCase({serviceRequestId:"sr1",page:1});
 assert.equal(data.caseVendorReports.length,1);assert.equal(data.caseVendorReports[0].issueId,"root");assert.equal(data.items[0].vendorReportedCost,700000);assert.equal(data.items[0].vendorReportedComplete,true);assert.equal(data.items[0].vendorReportIssueId,"root");
 const query=state.events.find(x=>x?.where?.vendorReportParentId===null);assert.equal(query.where.serviceRequestId,"sr1");assert.equal(query.where.actionMode,"VENDOR");assert.equal(query.take,undefined,"report scope is independent of TI pagination");
});

test("portal-first UI flag requires an active eligible vendor, active account/user and portal permission before any report",async()=>{
 const account={isActive:true,user:{isActive:true,roles:[{permissions:[{code:"VENDOR_TECHNICAL_ACCESS"}]}]}};
 const vendor={id:"v1",name:"Tí",isActive:true,role:"SERVICE",businessRoles:["TECHNICAL"],technicalAccount:account};
 const row={id:"ti1",vendorId:"v1",updatedAt:new Date(command.version),vendorReports:[],vendorWorkLines:[],actualCost:null,estimatedCost:null,serviceRequest:{id:"sr1",refNo:"SR1",product:null}};
 for(const [candidate,expected] of [[vendor,true],[{...vendor,isActive:false},false],[{...vendor,technicalAccount:null},false],[{...vendor,technicalAccount:{...account,isActive:false}},false],[{...vendor,technicalAccount:{...account,user:{...account.user,isActive:false}}},false],[{...vendor,technicalAccount:{...account,user:{...account.user,roles:[]}}},false],[{...vendor,businessRoles:["TRADE"]},false]]){
  const {api}=await fixture({rows:[row],vendors:[candidate]});const data=await api.getTechnicianWorkspace({q:"",view:"ALL",page:1});
  assert.equal(data.items[0].vendorPortalActive,expected);assert.equal(data.items[0].vendorReportIssueId,null);assert.deepEqual(Object.keys(data.vendors[0]).sort(),["id","name"],"account metadata is not exposed to UI");
 }
});

test("technical item identities include only the assigned staff and explicitly linked vendor avatar",async()=>{
 const base={id:"ti1",updatedAt:new Date(command.version),vendorReports:[],vendorWorkLines:[],actualCost:null,estimatedCost:null,serviceRequest:{id:"sr1",refNo:"SR1",product:null}};
 const vendor={id:"v1",name:"Tí",isActive:true,role:"SERVICE",businessRoles:["TECHNICAL"],technicalAccount:{isActive:true,user:{isActive:true,avatarUrl:"/avatar-ti.jpg",roles:[{permissions:[{code:"VENDOR_TECHNICAL_ACCESS"}]}]}}};
 const {api}=await fixture({rows:[{...base,user:{id:"staff-dat",name:"Đạt",avatarUrl:"/avatar-dat.jpg"}},{...base,id:"ti2",vendorId:"v1",vendorNameSnap:"Tí",actionMode:"VENDOR",user:null}],vendors:[vendor]});
 const data=await api.getTechnicianWorkspace({q:"",view:"ALL",page:1});
 assert.equal(data.items[0].technicianId,"staff-dat");assert.equal(data.items[0].technicianName,"Đạt");assert.equal(data.items[0].technicianAvatarUrl,"/avatar-dat.jpg");
 assert.equal(data.items[1].vendorAvatarUrl,"/avatar-ti.jpg");assert.equal(data.items[1].technicianAvatarUrl,null);
 assert.deepEqual(JSON.parse(JSON.stringify(data.vendors)),[{id:"v1",name:"Tí"}],"other vendor account/profile fields do not enter the picker DTO");
});
