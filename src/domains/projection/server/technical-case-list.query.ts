import { Prisma } from "@prisma/client";
import { prisma, type DB } from "@/server/db/client";
import { ensureProjectionReady } from "./projection-read.service";
import { TECHNICAL_ISSUE_BOARD_PROJECTION_KEY as KEY, TECHNICAL_ISSUE_BOARD_PROJECTION_VERSION as VERSION } from "./technical-issue-board.projection";
import type { TechnicalCasePage, TechnicalCaseOwner } from "@/domains/service/shared/technical-cases";
import {technicalCaseOwners} from "./technical-case-owners.repo";

export async function listTechnicalCases(params:URLSearchParams,_viewerId:string,db:DB=prisma):Promise<TechnicalCasePage>{
 await ensureProjectionReady(db,"technical-issue-board");
 const requested=params.get("scope"),scope=requested==="READY"?"INSPECT":["INSPECT","PROCESSING","DONE"].includes(requested||"")?requested!:"ALL";
 const sort=params.get("sort"),attention=params.get("attention"),priority=params.get("priority")||"ALL";
 const rawPage=Number(params.get("page")||1),page=Number.isSafeInteger(rawPage)?Math.max(1,Math.min(rawPage,100000)):1,size=25;
 const cutoff=params.get("doneRange")==="ALL"?null:new Date(Date.now()-(params.get("doneRange")==="30D"?30:14)*86400000).toISOString();
 const accentChars="àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ";
 const fold=(text:string)=>text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/Đ/g,"D").toLowerCase();
 const terms=fold((params.get("q")||"").trim().slice(0,150)).split(/\s+/).filter(Boolean);
 const search=terms.length?Prisma.join(terms.map(term=>Prisma.sql`TRANSLATE(LOWER("search"),${accentChars},${fold(accentChars)}) ILIKE ${"%"+term.replace(/[\\%_]/g,"\\$&")+"%"}`)," AND "):Prisma.sql`TRUE`;
 const order=sort==="DUE"?Prisma.sql`"dueAt" ASC NULLS LAST,"updatedAt" DESC,id`:sort==="UPDATED"?Prisma.sql`"updatedAt" DESC,id`:Prisma.sql`urgent DESC,"updatedAt" DESC,id`;
 const result=await db.$queryRaw<Array<{items:Array<TechnicalCasePage["items"][number]&{issueIds:string[]}>;total:bigint;counts:TechnicalCasePage["counts"]}>>(Prisma.sql`
 WITH source AS (SELECT "status", "dataJson" AS d FROM "ProjectionRecord" WHERE "projectionKey"=${KEY} AND "projectionVersion"=${VERSION} AND "status" IN ('INSPECT','READY','PROCESSING','DONE')),
 cases AS (
 SELECT d->>'serviceRequestId' AS id,MAX(d->'serviceRequest'->>'refNo') AS "refNo",MAX(d->'serviceRequest'->>'productTitle') AS title,MAX(d->'serviceRequest'->>'sku') AS sku,MAX(d->'serviceRequest'->>'imageUrl') AS "imageUrl",MAX(d->'serviceRequest'->>'productId') AS "productId",
 (ARRAY_AGG(d->>'id' ORDER BY CASE WHEN "status"='PROCESSING' THEN 0 WHEN "status"='INSPECT' THEN 1 WHEN "status"='READY' THEN 2 ELSE 3 END,d->>'id'))[1] AS "issueId",
 ARRAY_AGG(d->>'id' ORDER BY d->>'id') AS "issueIds",
 COUNT(*)::int AS total,COUNT(*) FILTER(WHERE "status"='DONE')::int AS done,
 CASE WHEN BOOL_AND("status"='DONE') THEN 'DONE' WHEN BOOL_OR("status" IN ('PROCESSING','DONE')) THEN 'PROCESSING' ELSE 'INSPECT' END AS stage,
 ARRAY_AGG(DISTINCT COALESCE(NULLIF(d->>'vendorName',''),CASE WHEN d->>'actionMode'='VENDOR' THEN 'Chưa gán NCC' ELSE 'Kỹ thuật' END)) AS owners,
 JSONB_AGG(DISTINCT JSONB_BUILD_OBJECT('label',COALESCE(NULLIF(d->>'vendorName',''),CASE WHEN d->>'actionMode'='VENDOR' THEN 'Chưa gán NCC' ELSE 'Kỹ thuật' END),'kind',CASE WHEN d->>'actionMode'='VENDOR' THEN CASE WHEN NULLIF(d->>'vendorName','') IS NOT NULL THEN 'VENDOR' ELSE 'UNASSIGNED' END ELSE 'INTERNAL' END)) AS "ownerDetails",
 MIN(NULLIF(d->>'expectedCompletionAt','')::timestamptz) FILTER(WHERE "status"<>'DONE') AS "dueAt",MAX(NULLIF(d->>'updatedAt','')::timestamptz) AS "updatedAt",
 SUM(COALESCE(NULLIF(d->>'actualCost','')::numeric,NULLIF(d->>'estimatedCost','')::numeric)) AS cost,
 COUNT(*) FILTER(WHERE COALESCE(d->>'actualCost',d->>'estimatedCost') IS NULL)::int AS "unknownCosts",
 COALESCE(BOOL_OR(UPPER(d->>'priority')='URGENT'),false) AS urgent,
 BOOL_OR("status"<>'DONE' AND NULLIF(d->>'expectedCompletionAt','')::timestamptz<NOW()) AS overdue,
 BOOL_OR(UPPER(COALESCE(d->>'priority','NORMAL'))=${priority}) AS "priorityMatch",
 STRING_AGG(CONCAT_WS(' ',d->>'summary',d->'serviceRequest'->>'refNo',d->'serviceRequest'->>'productTitle',d->'serviceRequest'->>'sku',d->>'vendorName',d->>'processingDetails'),' ') AS search
 FROM source WHERE NULLIF(d->>'serviceRequestId','') IS NOT NULL GROUP BY d->>'serviceRequestId'
 ), eligible AS (SELECT * FROM cases WHERE ${search}
 AND (stage<>'DONE' OR ${cutoff}::timestamptz IS NULL OR "updatedAt">=${cutoff}::timestamptz)
 AND (${priority}='ALL' OR "priorityMatch")
 AND (${attention||"ALL"}<>'OVERDUE' OR overdue) AND (${attention||"ALL"}<>'URGENT' OR urgent)
 ), filtered AS (SELECT * FROM eligible WHERE ${scope}='ALL' OR stage=${scope}),
 paged AS (SELECT id,"refNo",title,sku,"imageUrl","productId","issueId","issueIds",total,done,stage,owners,"ownerDetails","dueAt","updatedAt",cost,"unknownCosts",urgent,overdue FROM filtered ORDER BY ${order} LIMIT ${size}
 OFFSET LEAST(${page-1}::bigint,GREATEST((SELECT (COUNT(*)+${size-1})/${size} FROM filtered)-1,0))*${size})
 SELECT COALESCE((SELECT JSONB_AGG(paged) FROM paged),'[]'::jsonb) AS items,(SELECT COUNT(*) FROM filtered) AS total,
 (SELECT JSONB_BUILD_OBJECT('ALL',COUNT(*),'INSPECT',COUNT(*) FILTER(WHERE stage='INSPECT'),'PROCESSING',COUNT(*) FILTER(WHERE stage='PROCESSING'),'DONE',COUNT(*) FILTER(WHERE stage='DONE')) FROM eligible) AS counts`);
 const row=result[0],total=Number(row?.total||0),records=row?.items||[];
 const identities=await technicalCaseOwners(db,records.flatMap(item=>item.issueIds||[]));
 const items=records.map(({issueIds,...item})=>{
  const actual=(issueIds||[]).map(id=>identities.get(id)).filter((owner):owner is NonNullable<typeof owner>=>!!owner);
  const fallback:TechnicalCaseOwner[]=(item.ownerDetails||item.owners.map(label=>({label,kind:"INTERNAL" as const}))).map(owner=>({...owner,label:owner.label==="Nội bộ"?"Kỹ thuật":owner.label}));
  const ownerDetails=Array.from(new Map((actual.length?actual:fallback).map(owner=>[`${owner.kind}:${owner.id||owner.label}`,owner])).values());
  return {...item,owners:ownerDetails.map(owner=>owner.label),ownerDetails};
 });
 return {items,total,page:Math.min(page,Math.ceil(total/size)||1),pageSize:size,counts:row?.counts||{ALL:0,INSPECT:0,PROCESSING:0,DONE:0}};
}
