import { Prisma } from "@prisma/client";
import type { DB } from "@/server/db/client";
import { contactTransactionsSql } from "./contact-transactions.repo";
import type {
  ReconciliationQuery,
  ReconciliationRow,
  ReconciliationSummary,
  ReconciliationImageInput,
} from "../shared/vendor-reconciliation";

/** Same financial visibility for statements and private image authorization. Alias t is fixed. */
function visibleVendorRows() {
  return Prisma.sql`NOT t.cancelled AND t.status<>'DRAFT'
  AND (t.kind<>'TECHNICAL_ISSUE' OR EXISTS(SELECT 1 FROM "TechnicalIssue" ti WHERE ti.id=t.id AND ti."actionMode"='VENDOR' AND ti."executionStatus"='DONE' AND ti."isConfirmed"=TRUE))`;
}

/** Read model only. Identity and amounts follow canonical vendor/payment owners. */
export async function vendorReconciliationRepo(
  db: DB,
  vendorId: string,
  customerId: string | null,
  query: ReconciliationQuery,
) {
  const pageSize = 20;
  const source = contactTransactionsSql(
    "vendors",
    { acquisitions: "all", services: true },
    vendorId,
  );
  const view =
    query.view === "unpaid"
      ? Prisma.sql`(remaining IS NULL OR remaining>0)`
      : query.view === "paid"
        ? Prisma.sql`remaining=0 AND (total>0 OR paid>0)`
        : Prisma.sql`TRUE`;
  const kind =
    query.source === "all"
      ? Prisma.sql`TRUE`
      : Prisma.sql`kind=${query.source}`;
  const direction =
    query.direction === "all"
      ? Prisma.sql`TRUE`
      : Prisma.sql`direction=${query.direction}`;
  const search = query.q
    ? Prisma.sql`(reference ILIKE ${`%${query.q}%`} OR EXISTS(SELECT 1 FROM jsonb_array_elements(watches) w WHERE w->>'title' ILIKE ${`%${query.q}%`} OR w->>'sku' ILIKE ${`%${query.q}%`}))`
    : Prisma.sql`TRUE`;
  const period = Prisma.sql`${query.from ? Prisma.sql`date>=${query.from + "T00:00:00+07:00"}::timestamptz` : Prisma.sql`TRUE`} AND ${query.to ? Prisma.sql`date<(${query.to + "T00:00:00+07:00"}::timestamptz+interval '24 hours')` : Prisma.sql`TRUE`}`;
  const document = query.documentId
    ? Prisma.sql`id=${query.documentId} AND kind=${query.documentKind}`
    : Prisma.sql`TRUE`;
  const result = await db.$queryRaw<
    {
      data: {
        total: number;
        items: ReconciliationRow[];
        summaries: ReconciliationSummary[];
      };
    }[]
  >(Prisma.sql`
    WITH vendor_sources AS (${source}), ledger AS (
      SELECT t.id,t.kind,t."refNo" AS reference,t."createdAt" AS date,t.direction,t.currency,t.total,t."paidAmount" AS paid,t."remainingAmount" AS remaining,
        COALESCE(w.items,'[]'::jsonb) AS watches,COALESCE(w.count,0)::int AS "watchCount",t.status,t.title AS description,
        CASE WHEN t.kind='ACQUISITION' THEN 'BUY_FROM_VENDOR'
          WHEN t.kind='CONSIGNMENT' THEN COALESCE((SELECT CASE a.consignment->>'direction' WHEN 'OUT' THEN 'CONSIGN_TO_VENDOR' WHEN 'IN' THEN 'CONSIGN_FROM_VENDOR' END FROM "Acquisition" a WHERE a.id=t.id AND a.consignment->>'version'='1'),'CONSIGNMENT')
          WHEN t.kind='TECHNICAL_ISSUE' THEN 'TECHNICAL_SERVICE' ELSE 'SERVICE' END AS action
      FROM vendor_sources t
      LEFT JOIN LATERAL (
        SELECT jsonb_agg(jsonb_build_object('id',i.id,'title',i.title,'sku',i.sku,'quantity',i.quantity,'unitPrice',i.price,'lineTotal',i.line,'currency',i.currency) ORDER BY i.id) AS items,COUNT(*) AS count FROM (
          SELECT ai.id,ai."productTitle" AS title,p.sku,ai.quantity,ai."unitCost" AS price,ai."unitCost"*ai.quantity AS line,COALESCE(ai.currency,t.currency) AS currency FROM "AcquisitionItem" ai LEFT JOIN "Product" p ON p.id=ai."productId"
            WHERE t.kind IN ('ACQUISITION','CONSIGNMENT') AND ai."acquisitionId"=t.id
          UNION ALL
          SELECT s.id,p.title,p.sku,1,t.total,t.total,t.currency FROM "ServiceRequest" s LEFT JOIN "Product" p ON p.id=s."productId"
            WHERE t.kind IN ('TECHNICAL_ISSUE','SERVICE') AND s.id=t."targetId"
        ) i
      ) w ON TRUE
      WHERE t."contactId"=${vendorId} AND ${visibleVendorRows()}
      UNION ALL
      SELECT o.id,'ORDER',COALESCE(o."refNo",o.id),o."createdAt",'IN','VND',o.subtotal,COALESCE(pay.amount,0),GREATEST(o.subtotal-COALESCE(pay.amount,0),0),
        COALESCE(w.items,'[]'::jsonb),COALESCE(w.count,0)::int,o.status::text,''::text,'SELL_TO_VENDOR'
      FROM "Order" o
      LEFT JOIN LATERAL (SELECT SUM(p.amount) AS amount FROM "Payment" p
        WHERE p.order_id=o.id AND p.type='ORDER' AND p.direction='IN' AND p.currency='VND'
          AND p.status IN ('PAID','COLLECTED') AND p.purpose IN ('ORDER_FULL','ORDER_DEPOSIT','ORDER_REMAIN')
          AND (p.vendor_id IS NULL OR p.vendor_id=${vendorId})) pay ON TRUE
      LEFT JOIN LATERAL (SELECT jsonb_agg(jsonb_build_object('id',oi.id,'title',oi.title,'sku',p.sku,'quantity',oi.quantity,'unitPrice',oi."unitPriceAgreed",'lineTotal',oi.subtotal,'currency','VND') ORDER BY oi.id) AS items,COUNT(*) AS count
        FROM "OrderItem" oi LEFT JOIN "Product" p ON p.id=oi."productId" WHERE oi."orderId"=o.id) w ON TRUE
      WHERE ${customerId}::text IS NOT NULL AND o."customerId"=${customerId} AND o.status NOT IN ('DRAFT','CANCELLED')
    ), selected AS (SELECT * FROM ledger WHERE ${kind} AND ${direction} AND ${search} AND ${period} AND ${document}),
    paged AS (SELECT * FROM selected WHERE ${view} ORDER BY date DESC,kind,id LIMIT ${pageSize} OFFSET ${(query.page - 1) * pageSize}),
    summary AS (SELECT currency,direction,CASE WHEN currency='MIXED' THEN NULL ELSE SUM(remaining) END AS remaining,
      SUM(total) AS total,SUM(paid) AS paid,COUNT(*) FILTER(WHERE remaining IS NULL)::int AS unpriced,COUNT(*)::int AS count FROM selected GROUP BY currency,direction)
    SELECT jsonb_build_object('total',(SELECT COUNT(*)::int FROM selected WHERE ${view}),
      'items',COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p.date DESC,p.kind,p.id) FROM paged p),'[]'::jsonb),
      'summaries',COALESCE((SELECT jsonb_agg(to_jsonb(s) ORDER BY s.currency,s.direction) FROM summary s),'[]'::jsonb)) AS data`);
  return { ...result[0].data, pageSize };
}

/** Item IDs must belong to this exact visible document and current counterparty. */
export async function vendorReconciliationImageProductRepo(
  db: DB,
  vendorId: string,
  customerId: string | null,
  input: ReconciliationImageInput,
) {
  if (input.kind === "ORDER") {
    if (!customerId) return null;
    const rows = await db.$queryRaw<{ productId: string }[]>(Prisma.sql`
      SELECT oi."productId" FROM "OrderItem" oi JOIN "Order" o ON o.id=oi."orderId"
      WHERE oi.id=${input.itemId} AND o.id=${input.id} AND o."customerId"=${customerId}
        AND o.status NOT IN ('DRAFT','CANCELLED') AND oi."productId" IS NOT NULL LIMIT 1`);
    return rows[0]?.productId ?? null;
  }
  const source = contactTransactionsSql(
    "vendors",
    { acquisitions: "all", services: true },
    vendorId,
  );
  const rows = await db.$queryRaw<{ productId: string }[]>(Prisma.sql`
    WITH sources AS (${source}) SELECT COALESCE(ai."productId",s."productId") AS "productId" FROM sources t
    LEFT JOIN "AcquisitionItem" ai ON t.kind IN ('ACQUISITION','CONSIGNMENT') AND ai."acquisitionId"=t.id AND ai.id=${input.itemId}
    LEFT JOIN "ServiceRequest" s ON t.kind IN ('TECHNICAL_ISSUE','SERVICE') AND s.id=t."targetId" AND s.id=${input.itemId}
    WHERE t.id=${input.id} AND t.kind=${input.kind} AND t."contactId"=${vendorId} AND ${visibleVendorRows()}
      AND COALESCE(ai."productId",s."productId") IS NOT NULL LIMIT 1`);
  return rows[0]?.productId ?? null;
}

/** Caller first resolves an exact document through the canonical scoped ledger above. */
export async function vendorReconciliationReceiptsRepo(
  db: DB,
  vendorId: string,
  row: ReconciliationRow,
  page = 1,
) {
  const owner =
    row.kind === "ORDER"
      ? Prisma.sql`p.order_id=${row.id} AND p.type='ORDER' AND p.purpose IN ('ORDER_FULL','ORDER_DEPOSIT','ORDER_REMAIN')`
      : row.kind === "ACQUISITION" || row.kind === "CONSIGNMENT"
        ? Prisma.sql`p.acquisition_id=${row.id} AND p.type='ACQUISITION'`
        : row.kind === "TECHNICAL_ISSUE"
          ? Prisma.sql`p.technical_issue_id=${row.id} AND p.type='SERVICE'`
          : Prisma.sql`p.service_request_id=${row.id} AND p.technical_issue_id IS NULL AND p.type='SERVICE'`;
  const result = await db.$queryRaw<
    {
      data: {
        payments: import("../shared/vendor-reconciliation").ReconciliationReceipt[];
        count: number;
      };
    }[]
  >(Prisma.sql`
    WITH selected AS (
      SELECT p.id,COALESCE(p."refNo",p.id) AS reference,p.amount,p.currency,p.status::text,p.method::text,p."paidAt",p."createdAt",
        (p.status IN ('PAID','COLLECTED') AND p.currency=${row.currency} AND ${row.currency}<>'MIXED') AS counted
      FROM "Payment" p WHERE ${owner} AND p.direction::text=${row.direction} AND (p.vendor_id IS NULL OR p.vendor_id=${vendorId})
    ), paged AS (SELECT * FROM selected ORDER BY COALESCE("paidAt","createdAt") DESC,id DESC LIMIT 20 OFFSET ${(page - 1) * 20})
    SELECT jsonb_build_object('payments',COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY COALESCE(p."paidAt",p."createdAt") DESC,p.id DESC) FROM paged p),'[]'::jsonb),'count',(SELECT COUNT(*)::int FROM selected)) AS data`);
  return {
    payments: result[0].data.payments,
    paymentTotal: result[0].data.count,
    paymentPage: page,
    paymentPageSize: 20,
  };
}
