import {createHash} from "node:crypto";
import {BEN_ACCESS_HOST,benAccessConfigured} from "../shared/ben-access";

type Document=Record<string,unknown>;
export class BenAccessError extends Error{}
function canonical(value:unknown):unknown{if(Array.isArray(value))return value.map(canonical);if(value&&typeof value==="object")return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)]));return value;}
const digest=(value:unknown)=>createHash("sha256").update(JSON.stringify(canonical(value))).digest("hex");
const policyFields=["approval_required","approval_groups","isolation_required","purpose_justification_required","purpose_justification_prompt","session_duration","mfa_config","connection_rules","policy_resolution_account_id"] as const;
function comparable(p:Document){return {name:p.name,decision:p.decision,include:p.include||[],require:p.require||[],exclude:p.exclude||[],approval_required:!!p.approval_required,approval_groups:p.approval_groups||[],isolation_required:!!p.isolation_required,purpose_justification_required:!!p.purpose_justification_required,purpose_justification_prompt:p.purpose_justification_prompt||"",session_duration:p.session_duration||"",mfa_config:p.mfa_config||null,connection_rules:p.connection_rules||null,policy_resolution_account_id:p.policy_resolution_account_id||""};}
/** Fixed account/application from server configuration; neither model nor browser supplies URLs or tokens. */
export function benAccessCloudflare(env:Readonly<Record<string,string|undefined>>=process.env,request:typeof fetch=fetch){
 if(!benAccessConfigured(env))throw new BenAccessError("Chưa cấu hình công cụ cấp quyền Ben.");
 const base=`https://api.cloudflare.com/client/v4/accounts/${env.BEN_ACCESS_ACCOUNT_ID}/access/apps/${env.BEN_ACCESS_APPLICATION_ID}`;
 async function call(path:string,body?:Document){
  let response:Response;
  try{response=await request(base+path,{method:body?"POST":"GET",headers:{Authorization:`Bearer ${env.BEN_ACCESS_API_TOKEN}`,"Content-Type":"application/json"},...(body?{body:JSON.stringify(body)}:{}),cache:"no-store",redirect:"error",signal:AbortSignal.timeout(8000)});}catch{throw new BenAccessError("Chưa kết nối được Cloudflare. Chưa xác nhận kết quả cấp quyền.");}
  const text=await response.text();if(text.length>1500000)throw new BenAccessError("Phản hồi Cloudflare vượt giới hạn kiểm tra.");
  let payload:{success?:boolean;result?:unknown;result_info?:{total_pages?:number}};try{payload=JSON.parse(text);}catch{throw new BenAccessError("Cloudflare chưa trả về kết quả hợp lệ.");}
  if(!response.ok||payload.success!==true)throw new BenAccessError("Cloudflare chưa xác nhận thao tác. Kiểm tra cấu hình và quyền kết nối.");return payload;
 }
 async function snapshot(userId:string,email:string){
  const app=(await call("")).result as Document;
  if(!app||app.domain!==BEN_ACCESS_HOST||app.type!=="self_hosted")throw new BenAccessError("Cấu hình không trỏ đúng ứng dụng Ben. Không thay đổi quyền.");
  const template=(await call(`/policies/${env.BEN_ACCESS_TEMPLATE_POLICY_ID}`)).result as Document;
  if(!template||template.decision!=="allow"||![template.require||[],template.exclude||[]].every(Array.isArray))throw new BenAccessError("Chính sách mẫu cấp quyền Ben chưa hợp lệ.");
  const policies:Document[]=[];
  for(let page=1;page<=10;page++){const result=await call(`/policies?per_page=100&page=${page}`);if(!Array.isArray(result.result))throw new BenAccessError("Chưa đọc được danh sách quyền Ben.");policies.push(...result.result);if(page>=(result.result_info?.total_pages||1))break;if(page===10)throw new BenAccessError("Danh sách quyền Ben vượt giới hạn kiểm tra.");}
  const name=`Ben user ${userId}`;
  const body:Document={name,decision:"allow",include:[{email:{email}}],require:template.require||[],exclude:template.exclude||[]};
  for(const field of policyFields)if(template[field]!==undefined)body[field]=template[field];
  const existing=policies.filter(p=>p.name===name);
  if(existing.length>1||existing.some(p=>digest(comparable(p))!==digest(comparable(body))))throw new BenAccessError("Quyền Ben hiện có của user khác với yêu cầu. Cần quản trị viên kiểm tra; Ben không tự ghi đè.");
  const fingerprint=digest({account:env.BEN_ACCESS_ACCOUNT_ID,app:env.BEN_ACCESS_APPLICATION_ID,template:env.BEN_ACCESS_TEMPLATE_POLICY_ID,appSettings:{domain:app.domain,type:app.type,allowed_idps:app.allowed_idps,session_duration:app.session_duration},policies:policies.filter(p=>p.name!==name).map(p=>({id:p.id,...comparable(p),precedence:p.precedence})).sort((a,b)=>String(a.id).localeCompare(String(b.id))),body});
  return {body,fingerprint,existing:existing[0]};
 }
 return {snapshot,async grant(userId:string,email:string,expected:string,beforeWrite:()=>Promise<void>=async()=>{}){
  const before=await snapshot(userId,email);if(before.fingerprint!==expected)throw new BenAccessError("Cấu hình quyền Ben đã thay đổi. Hãy chuẩn bị và duyệt lại.");
  await beforeWrite();
  if(before.existing)return String(before.existing.id);
  // Create one application-exclusive policy; never replace another policy, app, DNS, tunnel or user role.
  const created=(await call("/policies",before.body)).result as Document;
  const after=await snapshot(userId,email);
  if(!created?.id||after.existing?.id!==created.id)throw new BenAccessError("Chưa xác nhận được quyền vừa cấp. Không báo hoàn tất.");
  return String(created.id);
 }};
}
