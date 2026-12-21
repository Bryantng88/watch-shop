import test from "node:test";
import assert from "node:assert/strict";
import {benAccessCloudflare} from "./ben-access-cloudflare";
const env={BEN_ACCESS_ENABLED:"1",BEN_ACCESS_API_TOKEN:"isolated-fixture-not-a-real-token",BEN_ACCESS_ACCOUNT_ID:"a".repeat(32),BEN_ACCESS_APPLICATION_ID:"11111111-1111-4111-8111-111111111111",BEN_ACCESS_TEMPLATE_POLICY_ID:"22222222-2222-4222-8222-222222222222"};
const user="33333333-3333-4333-8333-333333333333",email="fixture.user@gmail.com";
function fixture(){
 const app={domain:"ben.vinticwatches.vn",type:"self_hosted",allowed_idps:["fixture-google"],session_duration:"8h"};
 const template={id:env.BEN_ACCESS_TEMPLATE_POLICY_ID,name:"Existing app policy",decision:"allow",include:[{email:{email:"existing.admin@gmail.com"}}],require:[{login_method:{id:"fixture-google"}}],exclude:[{country:{country_code:"XX"}}],session_duration:"8h",approval_required:true,approval_groups:[{approvals_needed:1,email_addresses:["existing.admin@gmail.com"]}],isolation_required:true,purpose_justification_required:true,purpose_justification_prompt:"Work purpose",mfa_config:{mfa_disabled:false}};
 const policies:Record<string,unknown>[]=[template],writes:Record<string,unknown>[]=[];let loseResponse=false;
 const request:typeof fetch=async(input,options)=>{
  const url=new URL(String(input));assert.equal(url.origin,"https://api.cloudflare.com");assert.ok(url.pathname.startsWith(`/client/v4/accounts/${env.BEN_ACCESS_ACCOUNT_ID}/access/apps/${env.BEN_ACCESS_APPLICATION_ID}`));
  assert.equal(options?.redirect,"error");let result:unknown;
  if(options?.method==="POST"){assert.ok(url.pathname.endsWith("/policies"));const body=JSON.parse(String(options.body));writes.push(body);result={...body,id:"44444444-4444-4444-8444-444444444444"};policies.push(result as Record<string,unknown>);if(loseResponse)throw Error("fixture transport dropped response");}
  else if(url.pathname.endsWith("/policies/"+env.BEN_ACCESS_TEMPLATE_POLICY_ID))result=template;
  else if(url.pathname.endsWith("/policies"))result=policies;
  else result=app;
  return Response.json({success:true,result,result_info:{total_pages:1}});
 };
 return {api:benAccessCloudflare(env,request),app,template,policies,writes,loseResponse:()=>{loseResponse=true;}};
}
test("one explicit user grant copies all template conditions without modifying existing policies; replay reconciles",async()=>{
 const f=fixture(),snapshot=await f.api.snapshot(user,email);assert.equal(f.writes.length,0);
 let checked=0;const id=await f.api.grant(user,email,snapshot.fingerprint,async()=>{checked++;});assert.equal(checked,1);
 assert.equal(id,"44444444-4444-4444-8444-444444444444");assert.equal(f.writes.length,1);const body=f.writes[0];
 assert.deepEqual(body.include,[{email:{email}}]);for(const key of ["require","exclude","session_duration","approval_required","approval_groups","isolation_required","purpose_justification_required","purpose_justification_prompt","mfa_config"] as const)assert.deepEqual(body[key],f.template[key],key);
 assert.equal(body.decision,"allow");assert.equal(f.policies[0],f.template);await f.api.grant(user,email,snapshot.fingerprint);assert.equal(f.writes.length,1);
});
test("a lost create response is reconciled by exact managed identity, never blindly repeated",async()=>{
 const f=fixture(),s=await f.api.snapshot(user,email);f.loseResponse();await assert.rejects(f.api.grant(user,email,s.fingerprint));await f.api.grant(user,email,s.fingerprint);assert.equal(f.writes.length,1);
});
test("wrong host, stale conditions, changed existing grant and revoked writer fail closed",async()=>{
 const wrong=fixture();wrong.app.domain="admin.vinticwatches.vn";await assert.rejects(wrong.api.snapshot(user,email));assert.equal(wrong.writes.length,0);
 const stale=fixture(),s=await stale.api.snapshot(user,email);stale.template.require.push({login_method:{id:"changed-requirement"}});await assert.rejects(stale.api.grant(user,email,s.fingerprint));assert.equal(stale.writes.length,0);
 const revoked=fixture(),r=await revoked.api.snapshot(user,email);await assert.rejects(revoked.api.grant(user,email,r.fingerprint,async()=>{throw Error("revoked before write");}));assert.equal(revoked.writes.length,0);
 const existing=fixture(),e=await existing.api.snapshot(user,email);await existing.api.grant(user,email,e.fingerprint);existing.policies[1].include=[{everyone:{}}];await assert.rejects(existing.api.grant(user,email,e.fingerprint));assert.equal(existing.writes.length,1);
 assert.throws(()=>benAccessCloudflare({...env,BEN_ACCESS_API_TOKEN:""}));
});
