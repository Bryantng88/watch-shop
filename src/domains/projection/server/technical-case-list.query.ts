import { Prisma } from "@prisma/client";
import { prisma, type DB } from "@/server/db/client";
import { ensureProjectionReady } from "./projection-read.service";
import { TECHNICAL_ISSUE_BOARD_PROJECTION_KEY as KEY, TECHNICAL_ISSUE_BOARD_PROJECTION_VERSION as VERSION } from "./technical-issue-board.projection";
import type { TechnicalCasePage } from "@/domains/service/shared/technical-cases";

export async function listTechnicalCases(params:URLSearchParams,viewerId:string,db:DB=prisma):Promise<TechnicalCasePage>{
 await ensureProjectionReady(db,"technical-issue-board");
 const requested=params.get("scope"),scope=requested==="READY"?"INSPECT":["INSPECT","PROCESSING","DONE"].includes(requested||"")?requested!:"ALL";
 const sort=params.get("sort"),attention=params.get("attention"),comments=params.get("comments"),priority=params.get("priority")||"ALL";
 const rawPage=Number(params.get("page")||1),page=Number.isSafeInteger(rawPage)?Math.max(1,Math.min(rawPage,100000)):1,size=25;
 const cutoff=params.get("doneRange")==="ALL"?null:new Date(Date.now()-(params.get("doneRange")==="30D"?30:14)*86400000).toISOString();
 const mentionIds:string[]=[];
 if(attention==="MENTIONED" || comments==="MENTIONED_ME" || comments==="UNREAD_MENTION"){
  const rows=await db.taskItemActivity.findMany({where:{OR:[{metadataJson:{path:["mentionedUserIds"],array_contains:[viewerId]}},{replies:{some:{metadataJson:{path:["mentionedUserIds"],array_contains:[viewerId]}}}}]},select:{metadataJson:true,replies:{select:{metadataJson:true}}}});
  const unread=attention==="MENTIONED" || comments==="UNREAD_MENTION";
  for(const row of rows){const meta=row.metadataJson as Record<string,unknown>|null;if(meta?.targetType!=="TECHNICAL_ISSUE" || typeof meta.targetId!=="string")continue;
   const matches=(value:unknown)=>{const m=value as Record<string,unknown>|null;return Array.isArray(m?.mentionedUserIds)&&m.mentionedUserIds.includes(viewerId)&&(!unread || !Array.isArray(m.mentionReadByUserIds)||!m.mentionReadByUserIds.includes(viewerId));};
   if(matches(meta)||row.replies.some(reply=>matches(reply.metadataJson)))mentionIds.push(meta.targetId);
  }
 }
 const accentChars="àáảãạăằắẳẵặâầấẩẫậèéẻẽẹêềếểễệìíỉĩịòóỏõọôồốổỗộơờớởỡợùúủũụưừứửữựỳýỷỹỵđ";
 const fold=(text:string)=>text.normalize("NFD").replace(/[\u0300-\u036f]/g,"").replace(/đ/g,"d").replace(/Đ/g,"D").toLowerCase();
 const terms=fold((params.get("q")||"").trim().slice(0,150)).split(/\s+/).filter(Boolean);
 const search=terms.length?Prisma.join(terms.map(term=>Prisma.sql`TRANSLATE(LOWER("search"),${accentChars},${fold(accentChars)}) ILIKE ${"%"+term.replace(/[\\%_]/g,"\\$&")+"%"}`)," AND "):Prisma.sql`TRUE`;
 const order=sort==="DUE"?Prisma.sql`"dueAt" ASC NULLS LAST,"updatedAt" DESC,id`:sort==="UPDATED"?Prisma.sql`"updatedAt" DESC,id`:Prisma.sql`urgent DESC,"updatedAt" DESC,id`;
 const result=await db.$queryRaw<Array<{items:TechnicalCasePage["items"];total:bigint;counts:TechnicalCasePage["counts"]}>>(Prisma.sql`
 WITH source AS (SELECT "status", "dataJson" AS d FROM "ProjectionRecord" WHERE "projectionKey"=${KEY} AND "projectionVersion"=${VERSION} AND "status" IN ('INSPECT','READY','PROCESSING','DONE')),
 cases AS (
 SELECT d->>'serviceRequestId' AS id,MAX(d->'serviceRequest'->>'refNo') AS "refNo",MAX(d->'serviceRequest'->>'productTitle') AS title,MAX(d->'serviceRequest'->>'sku') AS sku,MAX(d->'serviceRequest'->>'imageUrl') AS "imageUrl",MAX(d->'serviceRequest'->>'productId') AS "productId",
 (ARRAY_AGG(d->>'id' ORDER BY CASE WHEN "status"='PROCESSING' THEN 0 WHEN "status"='INSPECT' THEN 1 WHEN "status"='READY' THEN 2 ELSE 3 END,d->>'id'))[1] AS "issueId",
 COUNT(*)::int AS total,COUNT(*) FILTER(WHERE "status"='DONE')::int AS done,
 CASE WHEN BOOL_AND("status"='DONE') THEN 'DONE' WHEN BOOL_OR("status" IN ('PROCESSING','DONE')) THEN 'PROCESSING' ELSE 'INSPECT' END AS stage,
 ARRAY_AGG(DISTINCT COALESCE(NULLIF(d->>'vendorName',''),CASE WHEN d->>'actionMode'='VENDOR' THEN 'Chưa gán NCC' ELSE 'Nội bộ' END)) AS owners,
 JSONB_AGG(DISTINCT JSONB_BUILD_OBJECT('label',COALESCE(NULLIF(d->>'vendorName',''),CASE WHEN d->>'actionMode'='VENDOR' THEN 'Chưa gán NCC' ELSE 'Nội bộ' END),'kind',CASE WHEN d->>'actionMode'='VENDOR' THEN CASE WHEN NULLIF(d->>'vendorName','') IS NOT NULL THEN 'VENDOR' ELSE 'UNASSIGNED' END ELSE 'INTERNAL' END)) AS "ownerDetails",
 MIN(NULLIF(d->>'expectedCompletionAt','')::timestamptz) FILTER(WHERE "status"<>'DONE') AS "dueAt",MAX(NULLIF(d->>'updatedAt','')::timestamptz) AS "updatedAt",
 SUM(COALESCE(NULLIF(d->>'actualCost','')::numeric,NULLIF(d->>'estimatedCost','')::numeric)) AS cost,
 COUNT(*) FILTER(WHERE COALESCE(d->>'actualCost',d->>'estimatedCost') IS NULL)::int AS "unknownCosts",
 COALESCE(BOOL_OR(UPPER(d->>'priority')='URGENT'),false) AS urgent,
 BOOL_OR("status"<>'DONE' AND NULLIF(d->>'expectedCompletionAt','')::timestamptz<NOW()) AS overdue,
 BOOL_OR(UPPER(COALESCE(d->>'priority','NORMAL'))=${priority}) AS "priorityMatch",
 BOOL_OR(COALESCE((d->>'commentCount')::int,0)>0) AS commented,
 ARRAY_AGG(d->>'id') AS ids,
 STRING_AGG(CONCAT_WS(' ',d->>'summary',d->'serviceRequest'->>'refNo',d->'serviceRequest'->>'productTitle',d->'serviceRequest'->>'sku',d->>'vendorName',d->>'processingDetails'),' ') AS search
 FROM source WHERE NULLIF(d->>'serviceRequestId','') IS NOT NULL GROUP BY d->>'serviceRequestId'
 ), eligible AS (SELECT * FROM cases WHERE ${search}
 AND (stage<>'DONE' OR ${cutoff}::timestamptz IS NULL OR "updatedAt">=${cutoff}::timestamptz)
 AND (${priority}='ALL' OR "priorityMatch")
 AND (${attention||"ALL"}<>'OVERDUE' OR overdue) AND (${attention||"ALL"}<>'URGENT' OR urgent)
 AND (${comments||"ALL"}<>'COMMENTED' OR commented)
 AND (${!(attention==="MENTIONED" || comments==="MENTIONED_ME" || comments==="UNREAD_MENTION")} OR ids && ${mentionIds}::text[])
 ), filtered AS (SELECT * FROM eligible WHERE ${scope}='ALL' OR stage=${scope}),
 paged AS (SELECT id,"refNo",title,sku,"imageUrl","productId","issueId",total,done,stage,owners,"ownerDetails","dueAt","updatedAt",cost,"unknownCosts",urgent,overdue FROM filtered ORDER BY ${order} LIMIT ${size}
 OFFSET LEAST(${page-1}::bigint,GREATEST((SELECT (COUNT(*)+${size-1})/${size} FROM filtered)-1,0))*${size})
 SELECT COALESCE((SELECT JSONB_AGG(paged) FROM paged),'[]'::jsonb) AS items,(SELECT COUNT(*) FROM filtered) AS total,
 (SELECT JSONB_BUILD_OBJECT('ALL',COUNT(*),'INSPECT',COUNT(*) FILTER(WHERE stage='INSPECT'),'PROCESSING',COUNT(*) FILTER(WHERE stage='PROCESSING'),'DONE',COUNT(*) FILTER(WHERE stage='DONE')) FROM eligible) AS counts`);
 const row=result[0],total=Number(row?.total||0);return {items:row?.items||[],total,page:Math.min(page,Math.ceil(total/size)||1),pageSize:size,counts:row?.counts||{ALL:0,INSPECT:0,PROCESSING:0,DONE:0}};
}
