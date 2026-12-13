import { Prisma } from "@prisma/client";
import type { DB } from "@/server/db/client";
import type { ContactKind, ContactPage, DirectoryView, DirectorySort, VendorReadScope } from "../shared/contact-directory";

/** Read composition only. IDs are canonical links; no name/phone inference. */
export function contactTransactionsSql(kind: ContactKind, scope: VendorReadScope = {acquisitions:"none",services:false}, vendorId?: string) {
  if(kind==="customers") return Prisma.sql`SELECT o.id, o."customerId" AS "contactId", 'ORDER'::text AS kind,
    COALESCE(o."refNo",o.id) AS "refNo", o."createdAt", o.status::text, o.subtotal AS total, 'VND'::text AS currency,
    o.status='COMPLETED' AS settled, o.status='CANCELLED' AS cancelled, ''::text AS title, o.id AS "targetId" FROM "Order" o WHERE o."customerId" IS NOT NULL`;
  const excludedType=scope.acquisitions==="watch"?Prisma.sql`ai."productType"<>'WATCH'`:scope.acquisitions==="inventory"?Prisma.sql`ai."productType" NOT IN ('WATCH','WATCH_STRAP','WATCH_CLASP')`:Prisma.sql`ai."productType" NOT IN ('WATCH_STRAP','WATCH_CLASP')`;
  const acqScope=scope.acquisitions==="all"?Prisma.sql`TRUE`:scope.acquisitions==="none"?Prisma.sql`FALSE`:Prisma.sql`EXISTS (SELECT 1 FROM "AcquisitionItem" ai WHERE ai."acquisitionId"=a.id) AND NOT EXISTS (SELECT 1 FROM "AcquisitionItem" ai WHERE ai."acquisitionId"=a.id AND ${excludedType})`;
  const document=Prisma.sql`COALESCE((a.consignment->>'version'='1' AND a.consignment->>'direction' IN ('IN','OUT') AND a.consignment->>'status' IN ('DRAFT','ACTIVE','SOLD','RETURNED','SETTLED','CANCELLED')),FALSE)`;
  const itemTitles=Prisma.sql`(SELECT string_agg(i."productTitle", ' · ' ORDER BY i.id) FROM (SELECT ai.id,ai."productTitle" FROM "AcquisitionItem" ai WHERE ai."acquisitionId"=a.id ORDER BY ai.id LIMIT 3) i)`;
  const consignment=Prisma.sql`COALESCE((a.type::text='CONSIGNMENT' OR ${document}),FALSE)`;
  return Prisma.sql`WITH sources AS (
    SELECT a.id,a."vendorId" AS "contactId",CASE WHEN ${consignment} THEN 'CONSIGNMENT' ELSE 'ACQUISITION' END AS kind,COALESCE(a."refNo",a.id) AS "refNo",a."acquiredAt" AS "createdAt",
      CASE WHEN ${document} THEN COALESCE(a.consignment->>'status',a."accquisitionStt"::text) ELSE a."accquisitionStt"::text END AS status,
      CASE WHEN ${document} AND a.consignment->>'status' IN ('RETURNED','CANCELLED') THEN 0 WHEN ${document} AND COALESCE(a.consignment->>'status','') NOT IN ('SOLD','SETTLED') THEN NULL ELSE a."totalAmount" END AS total,
      COALESCE(a.currency,'VND') AS currency,
      (a."accquisitionStt"::text='CANCELED' OR (${document} AND COALESCE(a.consignment->>'status' IN ('CANCELLED','RETURNED'),FALSE))) AS cancelled,
      COALESCE(NULLIF(${itemTitles},''),CASE WHEN ${consignment} THEN CASE WHEN a.consignment->>'direction'='OUT' THEN 'Gửi đối tác' ELSE 'Nhận ký gửi' END ELSE 'Phiếu nhập' END) AS title,
      a.id AS "targetId",CASE WHEN ${document} AND a.consignment->>'direction'='OUT' THEN 'IN' ELSE 'OUT' END AS direction
      FROM "Acquisition" a WHERE a."vendorId" IS NOT NULL AND ${acqScope} ${vendorId ? Prisma.sql`AND a."vendorId"=${vendorId}` : Prisma.empty}
    UNION ALL
    SELECT t.id,COALESCE(t."vendorId",s."vendorId"),'TECHNICAL_ISSUE',COALESCE(s."refNo",s.id)||' · '||LEFT(t.id,8),t."createdAt",t."executionStatus"::text,t."actualCost",'VND',t."canceledAt" IS NOT NULL OR t."executionStatus"::text IN ('CANCELED','CANCELLED'),COALESCE(NULLIF(t.summary,''),t.area,t."issueType"::text),s.id,'OUT'
      FROM "TechnicalIssue" t JOIN "ServiceRequest" s ON s.id=t."serviceRequestId" WHERE ${scope.services} AND COALESCE(t."vendorId",s."vendorId") IS NOT NULL ${vendorId ? Prisma.sql`AND COALESCE(t."vendorId",s."vendorId")=${vendorId}` : Prisma.empty}
    UNION ALL
    SELECT s.id,s."vendorId",'SERVICE',COALESCE(s."refNo",s.id),s."createdAt",s.status::text,
      CASE WHEN lp.currency='MIXED' OR lm.currency='MIXED' OR (lp.currency IS NOT NULL AND lm.currency IS NOT NULL AND lp.currency<>lm.currency) THEN NULL ELSE COALESCE(lm.total,lp.total,0) END,
      CASE WHEN lp.currency='MIXED' OR lm.currency='MIXED' OR (lp.currency IS NOT NULL AND lm.currency IS NOT NULL AND lp.currency<>lm.currency) THEN 'MIXED' ELSE COALESCE(lm.currency,lp.currency,'VND') END,s.status::text IN ('CANCELED','CANCELLED'),'Dịch vụ',s.id,'OUT'
      FROM "ServiceRequest" s
      LEFT JOIN LATERAL (SELECT SUM(p.amount) AS total,CASE WHEN COUNT(DISTINCT p.currency)>1 THEN 'MIXED' ELSE MIN(p.currency) END AS currency FROM "Payment" p WHERE p.service_request_id=s.id AND p.technical_issue_id IS NULL AND p.type='SERVICE' AND p.status IN ('UNPAID','PAID','COLLECTED') AND p.direction='OUT' AND (p.vendor_id IS NULL OR p.vendor_id=s."vendorId")) lp ON TRUE
      LEFT JOIN LATERAL (SELECT SUM(m."totalCost") AS total,CASE WHEN COUNT(DISTINCT m.currency)>1 THEN 'MIXED' ELSE MIN(m.currency) END AS currency FROM "MaintenanceRecord" m WHERE m."serviceRequestId"=s.id AND m."technicalIssueId" IS NULL AND (m."vendorId"=s."vendorId" OR m."vendorId" IS NULL)) lm ON TRUE
      WHERE ${scope.services} AND s."vendorId" IS NOT NULL ${vendorId ? Prisma.sql`AND s."vendorId"=${vendorId}` : Prisma.empty} AND (NOT EXISTS (SELECT 1 FROM "TechnicalIssue" t WHERE t."serviceRequestId"=s.id) OR lm.total IS NOT NULL OR lp.total IS NOT NULL)
  ) SELECT x.*,
    CASE WHEN x.currency='MIXED' THEN NULL ELSE COALESCE(p.paid,0) END AS "paidAmount",
    CASE WHEN x.cancelled THEN 0 WHEN x.status='DRAFT' OR x.total IS NULL OR x.currency='MIXED' THEN NULL ELSE GREATEST(x.total-COALESCE(p.paid,0),0) END AS "remainingAmount",
    COALESCE(p.count,0)::int AS "paymentCount", p.latest AS "lastPaymentAt",
    COALESCE((x.kind='CONSIGNMENT' AND x.status='SETTLED' AND x.total=0) OR (x.total>0 AND COALESCE(p.paid,0)>=x.total),FALSE) AS settled FROM sources x LEFT JOIN LATERAL (
    SELECT SUM(p.amount) AS paid, COUNT(*) AS count, MAX(p."paidAt") AS latest FROM "Payment" p WHERE p.status IN ('PAID','COLLECTED') AND p.direction::text=x.direction AND (
      (x.kind IN ('ACQUISITION','CONSIGNMENT') AND p.acquisition_id=x.id AND p.type='ACQUISITION') OR
      (x.kind='TECHNICAL_ISSUE' AND p.technical_issue_id=x.id AND p.type='SERVICE') OR
      (x.kind='SERVICE' AND p.service_request_id=x.id AND p.technical_issue_id IS NULL AND p.type='SERVICE'))
      AND p.currency=x.currency AND (p.vendor_id IS NULL OR p.vendor_id=x."contactId")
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
  const extra=kind==="vendors"?Prisma.sql`c.role,c."businessRoles",c."isActive",`:Prisma.empty;
  const result=await db.$queryRaw<{data:ContactPage}[]>(Prisma.sql`WITH transactions AS (${contactTransactionsSql(kind,scope)}),
    contacts AS (SELECT c.id,c.name,c.phone,c.email,c.address,c."updatedAt",${extra}
      COUNT(t.id) FILTER (WHERE ${selected})::int AS "orderCount",
      CASE WHEN COUNT(DISTINCT t.currency) FILTER(WHERE ${selected})>1 OR BOOL_OR(t.id IS NOT NULL AND (t.currency='MIXED' OR t.total IS NULL)) FILTER(WHERE ${selected}) THEN NULL ELSE COALESCE(SUM(t.total) FILTER(WHERE ${selected}),0) END AS "totalOrderValue",
      CASE WHEN COUNT(DISTINCT t.currency) FILTER(WHERE ${selected})>1 OR BOOL_OR(t.currency='MIXED') FILTER(WHERE ${selected}) THEN NULL ELSE COALESCE(MIN(t.currency) FILTER(WHERE ${selected}),'VND') END AS "orderCurrency",
      jsonb_build_object(
        'open',COUNT(t.id) FILTER(WHERE ${selected} AND NOT t.cancelled AND NOT t.settled),
        'completed',COUNT(t.id) FILTER(WHERE ${selected} AND NOT t.cancelled AND t.settled),
        'cancelled',COUNT(t.id) FILTER(WHERE ${selected} AND t.cancelled),
        'draft',COUNT(t.id) FILTER(WHERE ${selected} AND NOT t.cancelled AND t.status='DRAFT'),
        'unpriced',COUNT(t.id) FILTER(WHERE ${selected} AND NOT t.cancelled AND t.status<>'DRAFT' AND t.total IS NULL AND t.currency<>'MIXED'),
        'review',COUNT(t.id) FILTER(WHERE ${selected} AND NOT t.cancelled AND t.status<>'DRAFT' AND t.currency='MIXED'),
        'pending',COUNT(t.id) FILTER(WHERE ${selected} AND NOT t.cancelled AND t.status<>'DRAFT' AND t.currency<>'MIXED' AND t.total>0 AND NOT t.settled),
        'partial',${kind==="vendors"?Prisma.sql`COUNT(t.id) FILTER(WHERE ${selected} AND NOT t.cancelled AND t.status<>'DRAFT' AND t.currency<>'MIXED' AND t.total>0 AND NOT t.settled AND t."paidAmount">0)`:Prisma.sql`0`}
      ) AS "transactionSummary",
      jsonb_build_object('acquisitions',COUNT(t.id) FILTER(WHERE ${selected} AND t.kind='ACQUISITION'),'technicalIssues',COUNT(t.id) FILTER(WHERE ${selected} AND t.kind='TECHNICAL_ISSUE'),'consignments',COUNT(t.id) FILTER(WHERE ${selected} AND t.kind='CONSIGNMENT'),'services',COUNT(t.id) FILTER(WHERE ${selected} AND t.kind='SERVICE')) AS "transactionCounts",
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

