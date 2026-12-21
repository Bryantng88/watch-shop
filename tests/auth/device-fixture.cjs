const vm = require('node:vm');
const esbuild = require('esbuild');
async function load(entry, state, mocks = {}) {
 const built = await esbuild.build({entryPoints:[entry],bundle:true,platform:'node',format:'cjs',write:false,plugins:[{name:'session-fixture',setup(build){
  const modules={'@/server/db/client':'export const prisma=globalThis.__state.db;',...mocks};
  build.onResolve({filter:/.*/},args=>Object.hasOwn(modules,args.path)?{path:args.path,namespace:'session-fixture'}:null);
  build.onLoad({filter:/.*/,namespace:'session-fixture'},args=>({contents:modules[args.path]}));
 }}]});
 const module={exports:{}};
 vm.runInNewContext(built.outputFiles[0].text,{module,exports:module.exports,require,Buffer,URL,Request,Response,Headers,TextDecoder,Date,setTimeout,clearTimeout,process:{env:{NODE_ENV:'production',APP_URL:'https://app.example.invalid',AUTH_SECRET:'synthetic-only-secret-at-least-32-characters'}},__state:state});
 return module.exports;
}
function fixture() {
 const state={rows:new Map(),cookies:[],jar:new Map(),active:true,passwordOK:true,lastLogin:0};
 state.user={id:'fixture-user',isActive:true,passwordHash:'fixture-only',roles:[],email:'long@example.invalid',name:'Long',vendorTechnicalAccount:null};
 const matches=(row,where)=>Object.entries(where).every(([key,value])=>value&&typeof value==='object'&&'gt' in value?row[key]>value.gt:value instanceof Date?row[key].getTime()===value.getTime():row[key]===value);
 state.db={authDeviceSession:{
  create:async({data})=>{state.rows.set(data.id,{...data,revokedAt:null});return data;},
  findUnique:async({where,include})=>{const row=state.rows.get(where.id);return row?{...row,...(include?{user:state.user}:{})}:null;},
  updateMany:async({where,data})=>{let count=0;for(const row of state.rows.values())if(matches(row,where)){Object.assign(row,data);count++;}return {count};},
 }};
 state.cookieStore={get:name=>state.jar.has(name)?{value:state.jar.get(name)}:undefined,set:(name,value,options)=>{state.cookies.push([name,value,options]);state.jar.set(name,value);}};
 return state;
}
module.exports={load,fixture};
