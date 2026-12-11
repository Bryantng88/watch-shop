import {Prisma} from "@prisma/client";
import type {DB} from "@/server/db/client";
import type {TechnicalInsightQuery,TechnicalInsights} from "../shared/vendor-technical-insights";

/** Historical read only. TI actualCost is authoritative; never add its mirrored logs.
 * Legacy services with no TI use approved cost entries, or the latest completed
 * snapshot when no cost entries exist. One sample per service/catalog/currency.
 * Catalog IDs define operations; free-text notes are never guessed into groups.
 */
export async function vendorTechnicalInsightsRepo(db:DB,vendorId:string,query:TechnicalInsightQuery):Promise<TechnicalInsights>{
 const pageSize=query.group?10:20;
 const period=query.period==="all"?Prisma.sql`TRUE`:Prisma.sql`"completedAt">=CURRENT_TIMESTAMP-${Number(query.period)}*INTERVAL '1 month'`;
 const selection=query.group?Prisma.sql`key=${query.group} AND currency=${query.currency}`:Prisma.sql`key IS NOT NULL`;
 const result=await db.$queryRaw<{data:TechnicalInsights}[]>(Prisma.sql`
 WITH ti AS (
  SELECT t.id,'TI'::text AS source,t."serviceRequestId",COALESCE(s."refNo",s.id) AS reference,
   CASE WHEN sc.id IS NOT NULL THEN 'SC:'||sc.id WHEN td.id IS NOT NULL THEN 'TD:'||td.id END AS key,
   COALESCE(sc.name,td.name) AS name,t."actualCost" AS amount,'VND'::text AS currency,
   (COALESCE(t."completedAt",t."updatedAt") AT TIME ZONE 'UTC') AS "completedAt"
  FROM "TechnicalIssue" t JOIN "ServiceRequest" s ON s.id=t."serviceRequestId"
  LEFT JOIN "ServiceCatalog" sc ON sc.id=t."serviceCatalogId"
  LEFT JOIN "TechnicalDetailCatalog" td ON td.id=t."technicalDetailCatalogId"
  WHERE (t."vendorId"=${vendorId} OR (t."vendorId" IS NULL AND s."vendorId"=${vendorId}))
   AND t."executionStatus"::text='DONE' AND t."canceledAt" IS NULL
   AND s.status::text NOT IN ('CANCELED','CANCELLED')
 ), legacy AS (
  SELECT s.id,s."refNo",s."servicecatalogid",s."updatedAt" FROM "ServiceRequest" s
  WHERE s."vendorId"=${vendorId} AND s.status::text IN ('COMPLETED','DELIVERED')
   AND NOT EXISTS(SELECT 1 FROM "TechnicalIssue" t WHERE t."serviceRequestId"=s.id)
 ), eligible_logs AS (
  SELECT m.*,COALESCE(m."serviceCatalogId",s.servicecatalogid) AS catalog,
   COALESCE(m."servicedAt",m."createdAt") AS completed
  FROM legacy s JOIN "MaintenanceRecord" m ON m."serviceRequestId"=s.id
  WHERE m."technicalIssueId" IS NULL AND (m."vendorId"=${vendorId} OR m."vendorId" IS NULL)
   AND m."approvalStatus"::text IN ('APPROVED','NOT_REQUIRED') AND m."totalCost">=0
   AND m."eventType"::text IN ('COST','COMPLETED')
 ), cost_logs AS (
  SELECT * FROM eligible_logs WHERE "eventType"::text='COST'
 ), snapshots AS (
  SELECT DISTINCT ON(m."serviceRequestId",m.catalog,m.currency) m.* FROM eligible_logs m
  WHERE m."eventType"::text='COMPLETED'
   AND NOT EXISTS(SELECT 1 FROM cost_logs c WHERE c."serviceRequestId"=m."serviceRequestId")
  ORDER BY m."serviceRequestId",m.catalog,m.currency,m.completed DESC,m.id DESC
 ), selected_logs AS (SELECT * FROM cost_logs UNION ALL SELECT * FROM snapshots),
 legacy_cost AS (
  SELECT m."serviceRequestId",m.catalog,m.currency,SUM(m."totalCost") AS amount,MAX(m.completed) AS completed
  FROM selected_logs m GROUP BY m."serviceRequestId",m.catalog,m.currency
 ), legacy_rows AS (
  SELECT s.id||':'||COALESCE(m.catalog,'unknown')||':'||COALESCE(m.currency,'VND') AS id,'SERVICE'::text AS source,
   s.id AS "serviceRequestId",COALESCE(s."refNo",s.id) AS reference,
   CASE WHEN sc.id IS NOT NULL THEN 'SC:'||sc.id END AS key,sc.name,m.amount,
   COALESCE(m.currency,'VND') AS currency,(COALESCE(m.completed,s."updatedAt") AT TIME ZONE 'UTC') AS "completedAt"
  FROM legacy s LEFT JOIN legacy_cost m ON m."serviceRequestId"=s.id
  LEFT JOIN "ServiceCatalog" sc ON sc.id=m.catalog
 ), sources AS (SELECT * FROM ti UNION ALL SELECT * FROM legacy_rows),
 bounded AS (SELECT * FROM sources WHERE ${period}),
 priced AS (SELECT * FROM bounded WHERE amount>=0 AND currency ~ '^[A-Z]{3}$' AND ${selection}),
 grouped AS (
  SELECT key,MAX(name) AS name,currency,COUNT(*)::int AS count,AVG(amount) AS average,
   MIN(amount) AS minimum,MAX(amount) AS maximum,
   (array_agg(amount ORDER BY "completedAt" DESC,id DESC))[1] AS "latestAmount",MAX("completedAt") AS "latestAt"
  FROM priced GROUP BY key,currency
 ), group_page AS (SELECT * FROM grouped ORDER BY count DESC,name,key,currency LIMIT 20 OFFSET ${(query.page-1)*20}),
 sample_page AS (SELECT id,source,"serviceRequestId",reference,amount,currency,"completedAt" FROM priced ORDER BY "completedAt" DESC,id DESC LIMIT 10 OFFSET ${(query.page-1)*10})
 SELECT jsonb_build_object(
  'groups',COALESCE((SELECT jsonb_agg(to_jsonb(g) ORDER BY count DESC,name,key,currency) FROM group_page g),'[]'::jsonb),
  'samples',CASE WHEN ${Boolean(query.group)} THEN COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY "completedAt" DESC,id DESC) FROM sample_page p),'[]'::jsonb) ELSE '[]'::jsonb END,
  'total',CASE WHEN ${Boolean(query.group)} THEN (SELECT COUNT(*)::int FROM priced) ELSE (SELECT COUNT(*)::int FROM grouped) END,
  'page',${query.page},'pageSize',${pageSize},
  'unclassified',(SELECT COUNT(*)::int FROM bounded WHERE key IS NULL AND amount>=0 AND currency ~ '^[A-Z]{3}$'),
  'unpriced',(SELECT COUNT(*)::int FROM bounded WHERE amount IS NULL OR amount<0 OR currency !~ '^[A-Z]{3}$')
 ) AS data`);
 return result[0].data;
}
