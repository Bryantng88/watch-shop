import { Prisma } from "@prisma/client";
import type { DB } from "@/server/db/client";
import type { ContactKind, ContactPage, DirectoryView, DirectorySort, VendorReadScope } from "../shared/contact-directory";

/** Read composition only. IDs are canonical links; no name/phone inference. */
export function contactTransactionsSql(kind: ContactKind, scope: VendorReadScope = {acquisitions:"none",services:false}) {
  if(kind==="customers") return Prisma.sql`SELECT o.id, o."customerId" AS "contactId", 'ORDER'::text AS kind,
    COALESCE(o."refNo",o.id) AS "refNo", o."createdAt", o.status::text, o.subtotal AS total, 'VND'::text AS currency,
    o.status='COMPLETED' AS settled, o.status='CANCELLED' AS cancelled, ''::text AS title, o.id AS "targetId" FROM "Order" o WHERE o."customerId" IS NOT NULL`;
  const excludedType=scope.acquisitions==="watch"?Prisma.sql`ai."productType"<>'WATCH'`:scope.acquisitions==="inventory"?Prisma.sql`ai."productType" NOT IN ('WATCH','WATCH_STRAP','WATCH_CLASP')`:Prisma.sql`ai."productType" NOT IN ('WATCH_STRAP','WATCH_CLASP')`;
  const acqScope=scope.acquisitions==="all"?Prisma.sql`TRUE`:scope.acquisitions==="none"?Prisma.sql`FALSE`:Prisma.sql`EXISTS (SELECT 1 FROM "AcquisitionItem" ai WHERE ai."acquisitionId"=a.id) AND NOT EXISTS (SELECT 1 FROM "AcquisitionItem" ai WHERE ai."acquisitionId"=a.id AND ${excludedType})`;
  return Prisma.sql`WITH sources AS (
    SELECT a.id,a."vendorId" AS "contactId",'ACQUISITION'::text AS kind,COALESCE(a."refNo",a.id) AS "refNo",a."acquiredAt" AS "createdAt",a."accquisitionStt"::text AS status,COALESCE(a."totalAmount",0) AS total,COALESCE(a.currency,'VND') AS currency,a."accquisitionStt"='CANCELED' AS cancelled,'Phiếu nhập'::text AS title,a.id AS "targetId",CASE WHEN a.consignment->>'direction'='OUT' THEN 'IN' ELSE 'OUT' END AS direction
      FROM "Acquisition" a WHERE a."vendorId" IS NOT NULL AND ${acqScope}
    UNION ALL
    SELECT t.id,COALESCE(t."vendorId",s."vendorId"),'TECHNICAL_ISSUE',COALESCE(s."refNo",s.id)||' · '||LEFT(t.id,8),t."createdAt",t."executionStatus"::text,COALESCE(t."actualCost",0),'VND',t."canceledAt" IS NOT NULL OR t."executionStatus"::text IN ('CANCELED','CANCELLED'),COALESCE(t.area,t."issueType"::text),s.id,'OUT'
      FROM "TechnicalIssue" t JOIN "ServiceRequest" s ON s.id=t."serviceRequestId" WHERE ${scope.services} AND COALESCE(t."vendorId",s."vendorId") IS NOT NULL
    UNION ALL
    SELECT s.id,s."vendorId",'SERVICE',COALESCE(s."refNo",s.id),s."createdAt",s.status::text,
      CASE WHEN lp.currency='MIXED' OR lm.currency='MIXED' OR (lp.currency IS NOT NULL AND lm.currency IS NOT NULL AND lp.currency<>lm.currency) THEN NULL ELSE COALESCE(lm.total,lp.total,0) END,
      CASE WHEN lp.currency='MIXED' OR lm.currency='MIXED' OR (lp.currency IS NOT NULL AND lm.currency IS NOT NULL AND lp.currency<>lm.currency) THEN 'MIXED' ELSE COALESCE(lm.currency,lp.currency,'VND') END,s.status::text IN ('CANCELED','CANCELLED'),'Dịch vụ',s.id,'OUT'
      FROM "ServiceRequest" s
      LEFT JOIN LATERAL (SELECT SUM(p.amount) AS total,CASE WHEN COUNT(DISTINCT p.currency)>1 THEN 'MIXED' ELSE MIN(p.currency) END AS currency FROM "Payment" p WHERE p.service_request_id=s.id AND p.technical_issue_id IS NULL AND p.type='SERVICE' AND p.status IN ('UNPAID','PAID','COLLECTED') AND p.direction='OUT') lp ON TRUE
      LEFT JOIN LATERAL (SELECT SUM(m."totalCost") AS total,CASE WHEN COUNT(DISTINCT m.currency)>1 THEN 'MIXED' ELSE MIN(m.currency) END AS currency FROM "MaintenanceRecord" m WHERE m."serviceRequestId"=s.id AND m."technicalIssueId" IS NULL AND (m."vendorId"=s."vendorId" OR m."vendorId" IS NULL)) lm ON TRUE
      WHERE ${scope.services} AND s."vendorId" IS NOT NULL AND NOT EXISTS (SELECT 1 FROM "TechnicalIssue" t WHERE t."serviceRequestId"=s.id)
  ) SELECT x.*,COALESCE(x.total>0 AND COALESCE(p.paid,0)>=x.total,FALSE) AS settled FROM sources x LEFT JOIN LATERAL (
    SELECT SUM(p.amount) AS paid FROM "Payment" p WHERE p.status IN ('PAID','COLLECTED') AND p.direction::text=x.direction AND (
      (x.kind='ACQUISITION' AND p.acquisition_id=x.id AND p.type='ACQUISITION') OR
      (x.kind='TECHNICAL_ISSUE' AND p.technical_issue_id=x.id AND p.type='SERVICE') OR
      (x.kind='SERVICE' AND p.service_request_id=x.id AND p.technical_issue_id IS NULL AND p.type='SERVICE'))
      AND p.currency=x.currency
  ) p ON TRUE`;
}
export function transactionViewSql(view: DirectoryView) {
  return view==="open"||view==="unpaid"?Prisma.sql`NOT t.cancelled AND NOT t.settled`:view==="completed"||view==="paid"?Prisma.sql`NOT t.cancelled AND t.settled`:Prisma.sql`TRUE`;
}
export async function contactTransactionDirectoryRepo(db: DB,kind:ContactKind,q:string,page:number,view:DirectoryView,sort:DirectorySort,scope?:VendorReadScope) {
  const table=kind==="customers"?Prisma.sql`"Customer"`:Prisma.sql`"Vendor"`;
  const text=q?Prisma.sql`(c.name ILIKE ${`%${q}%`} OR c.phone ILIKE ${`%${q}%`} OR c.email ILIKE ${`%${q}%`})`:Prisma.sql`TRUE`;
  const selected=transactionViewSql(view);
  const order=sort==="ordersAsc"?Prisma.sql`"orderCount" ASC,name ASC,id ASC`:sort==="ordersDesc"?Prisma.sql`"orderCount" DESC,name ASC,id ASC`:Prisma.sql`name ASC,id ASC`;
  const extra=kind==="vendors"?Prisma.sql`c.role,c."isActive",`:Prisma.empty;
  const result=await db.$queryRaw<{data:ContactPage}[]>(Prisma.sql`WITH transactions AS (${contactTransactionsSql(kind,scope)}),
    contacts AS (SELECT c.id,c.name,c.phone,c.email,c.address,c."updatedAt",${extra}
      COUNT(t.id) FILTER (WHERE ${selected})::int AS "orderCount",
      CASE WHEN COUNT(DISTINCT t.currency) FILTER(WHERE ${selected})>1 OR BOOL_OR(t.currency='MIXED') FILTER(WHERE ${selected}) THEN NULL ELSE COALESCE(SUM(t.total) FILTER(WHERE ${selected}),0) END AS "totalOrderValue",
      CASE WHEN COUNT(DISTINCT t.currency) FILTER(WHERE ${selected})>1 OR BOOL_OR(t.currency='MIXED') FILTER(WHERE ${selected}) THEN NULL ELSE COALESCE(MIN(t.currency) FILTER(WHERE ${selected}),'VND') END AS "orderCurrency",
      COUNT(t.id) FILTER(WHERE NOT t.cancelled AND NOT t.settled)::int AS open,
      COUNT(t.id) FILTER(WHERE NOT t.cancelled AND t.settled)::int AS completed
    FROM ${table} c LEFT JOIN transactions t ON t."contactId"=c.id WHERE ${text} GROUP BY c.id),
    selected AS (SELECT * FROM contacts WHERE ${view==="all"?Prisma.sql`TRUE`:Prisma.sql`"orderCount">0`}),
    paged AS (SELECT * FROM selected ORDER BY ${order} LIMIT 30 OFFSET ${(page-1)*30})
    SELECT jsonb_build_object('items',COALESCE((SELECT jsonb_agg(to_jsonb(p)-'open'-'completed' ORDER BY ${order}) FROM paged p),'[]'::jsonb),
      'total',(SELECT COUNT(*)::int FROM selected),'page',${page},'pageSize',30,'viewCounts',
      jsonb_build_object('all',(SELECT COUNT(*)::int FROM contacts),${kind==="customers"?'open':'unpaid'},(SELECT COUNT(*)::int FROM contacts WHERE open>0),${kind==="customers"?'completed':'paid'},(SELECT COUNT(*)::int FROM contacts WHERE completed>0))) AS data`);
  const data=result[0].data;
  return {...data,items:data.items.map(item=>({...item,updatedAt:new Date(item.updatedAt).toISOString()}))};
}
