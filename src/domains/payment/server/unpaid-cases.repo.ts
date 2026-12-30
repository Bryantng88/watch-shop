import { Prisma } from "@prisma/client";
import type { DB } from "@/server/db/client";
import type { UnpaidArea, UnpaidCase, UnpaidCasePage, UnpaidCasePayment, UnpaidCasePaymentsPage, UnpaidCaseQuery } from "../shared/unpaid-cases";

/** Mirrors paymentBusinessWhere: overlapping shipment/order references belong to shipment. */
function source(area: UnpaidArea) {
  const common = Prisma.sql`p."acquisition_id" IS NULL AND p."service_request_id" IS NULL AND p."technical_issue_id" IS NULL`;
  switch (area) {
    case "order": return { id: Prisma.sql`p."order_id"`, joins: Prisma.empty, where: Prisma.sql`p."order_id" IS NOT NULL AND p."shipment_id" IS NULL AND ${common}` };
    case "acquisition": return { id: Prisma.sql`p."acquisition_id"`, joins: Prisma.empty, where: Prisma.sql`p."acquisition_id" IS NOT NULL AND p."order_id" IS NULL AND p."shipment_id" IS NULL AND p."service_request_id" IS NULL AND p."technical_issue_id" IS NULL` };
    case "technical": return { id: Prisma.sql`COALESCE(p."service_request_id", ti."serviceRequestId", p."technical_issue_id")`, joins: Prisma.sql`LEFT JOIN "TechnicalIssue" ti ON ti."id" = p."technical_issue_id"`, where: Prisma.sql`(p."service_request_id" IS NOT NULL OR p."technical_issue_id" IS NOT NULL) AND p."order_id" IS NULL AND p."acquisition_id" IS NULL AND p."shipment_id" IS NULL` };
    case "shipment": return { id: Prisma.sql`CASE WHEN p."shipment_id" ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' THEN p."shipment_id"::uuid::text ELSE p."shipment_id" END`, joins: Prisma.empty, where: Prisma.sql`p."shipment_id" IS NOT NULL AND ${common}` };
    default: throw Error("Unsupported unpaid area");
  }
}

function identity(area: UnpaidArea) {
  switch (area) {
    case "technical": return Prisma.sql`
      SELECT c.*, r."refNo", COALESCE(product."title",r."modelSnapshot",r."refNo",'Phiếu dịch vụ') AS title,
        COALESCE(product."primaryImageUrl",r."primaryImageUrlSnapshot") AS "imageUrl"
      FROM cases c LEFT JOIN "ServiceRequest" r ON r."id"=c.id LEFT JOIN "Product" product ON product."id"=r."productId"`;
    case "order": return Prisma.sql`
      SELECT c.*, r."refNo", COALESCE(item.title,r."customerName",r."refNo",'Đơn hàng') AS title, item.image AS "imageUrl"
      FROM cases c LEFT JOIN "Order" r ON r."id"=c.id
      LEFT JOIN LATERAL (SELECT COALESCE(product."title",i."title") AS title, COALESCE(product."primaryImageUrl",i."img") AS image
        FROM "OrderItem" i LEFT JOIN "Product" product ON product."id"=i."productId" WHERE i."orderId"=r."id" ORDER BY i."createdAt",i."id" LIMIT 1) item ON true`;
    case "acquisition": return Prisma.sql`
      SELECT c.*, r."refNo", COALESCE(item.title,r."refNo",'Phiếu nhập') AS title, item.image AS "imageUrl"
      FROM cases c LEFT JOIN "Acquisition" r ON r."id"=c.id
      LEFT JOIN LATERAL (SELECT COALESCE(product."title",i."productTitle") AS title, product."primaryImageUrl" AS image
        FROM "AcquisitionItem" i LEFT JOIN "Product" product ON product."id"=i."productId" WHERE i."acquisitionId"=r."id" ORDER BY i."createdAt",i."id" LIMIT 1) item ON true`;
    case "shipment": return Prisma.sql`
      SELECT c.*, r."refNo", COALESCE(item.title,r."customerName",r."refNo",'Hồ sơ vận chuyển') AS title, item.image AS "imageUrl"
      FROM cases c LEFT JOIN "Shipment" r ON r."id"::text=c.id
      LEFT JOIN LATERAL (SELECT COALESCE(product."title",i."title") AS title, COALESCE(product."primaryImageUrl",i."img") AS image
        FROM "OrderItem" i LEFT JOIN "Product" product ON product."id"=i."productId" WHERE i."orderId"=r."orderId" ORDER BY i."createdAt",i."id" LIMIT 1) item ON true`;
    default: throw Error("Unsupported unpaid area");
  }
}

/** Canonical positive UNPAID rows only; never infer debt from workflow completion or estimates. */
export function unpaidCaseListSql(input: UnpaidCaseQuery) {
  const scope = source(input.area);
  const pattern = `%${input.q.replace(/[\\%_]/g, "\\$&")}%`;
  const base = Prisma.sql`
    WITH debt AS (
      SELECT ${scope.id} AS id, p."currency", COALESCE(p."direction"::text,'UNKNOWN') AS direction,
        SUM(p."amount")::text AS amount, COUNT(*)::integer AS "paymentCount", MAX(p."updatedAt") AT TIME ZONE 'UTC' AS "updatedAt"
      FROM "Payment" p ${scope.joins}
      WHERE p."status"='UNPAID' AND p."amount">0 AND ${scope.where}
      GROUP BY ${scope.id},p."currency",p."direction"
    ), cases AS (
      SELECT id, SUM("paymentCount")::integer AS "paymentCount", MAX("updatedAt") AS "updatedAt",
        jsonb_agg(jsonb_build_object('currency',currency,'direction',direction,'amount',amount,'paymentCount',"paymentCount") ORDER BY currency,direction) AS balances
      FROM debt GROUP BY id
    )`;
  if (input.summary) return Prisma.sql`${base} SELECT COUNT(*)::integer AS "allCount" FROM cases`;
  return Prisma.sql`${base}, identified AS (${identity(input.area)}), matched AS (
      SELECT * FROM identified WHERE ${input.q}='' OR COALESCE("refNo",'') ILIKE ${pattern} OR title ILIKE ${pattern} OR id ILIKE ${pattern}
    )
    SELECT (SELECT COUNT(*)::integer FROM cases) AS "allCount", (SELECT COUNT(*)::integer FROM matched) AS total,
      COALESCE((SELECT jsonb_agg(to_jsonb(page_rows) ORDER BY page_rows."updatedAt" DESC,page_rows.id) FROM (
        SELECT * FROM matched ORDER BY "updatedAt" DESC,id LIMIT ${input.pageSize} OFFSET ${(input.page-1)*input.pageSize}
      ) page_rows),'[]'::jsonb) AS items`;
}

export function unpaidCasePaymentsSql(input: UnpaidCaseQuery & { caseId: string }) {
  const scope = source(input.area);
  const label=input.area==="technical"?Prisma.sql`ti."summary"`:Prisma.sql`NULL::text`;
  // Recipient display belongs to the payment, not a later reassignment of the TI.
  const counterparty=Prisma.sql`p."payeeName"`;
  return Prisma.sql`WITH matching AS (
    SELECT p."id",p."refNo",p."amount"::text AS amount,p."currency",COALESCE(p."direction"::text,'UNKNOWN') AS direction,
      ${label} AS label,${counterparty} AS counterparty,p."purpose"::text AS purpose,p."method"::text AS method,p."updatedAt" AT TIME ZONE 'UTC' AS "updatedAt"
    FROM "Payment" p ${scope.joins} WHERE p."status"='UNPAID' AND p."amount">0 AND ${scope.where} AND ${scope.id}=${input.caseId}
  ) SELECT (SELECT COUNT(*)::integer FROM matching) AS total,
    COALESCE((SELECT jsonb_agg(to_jsonb(page_rows) ORDER BY page_rows."updatedAt" DESC,page_rows.id) FROM (
      SELECT * FROM matching ORDER BY "updatedAt" DESC,id LIMIT ${input.pageSize} OFFSET ${(input.page-1)*input.pageSize}
    ) page_rows),'[]'::jsonb) AS items`;
}

export async function listUnpaidCases(db: DB, input: UnpaidCaseQuery): Promise<UnpaidCasePage | { allCount: number }> {
  const [result] = await db.$queryRaw<Array<{ allCount: number; total?: number; items?: UnpaidCase[] }>>(unpaidCaseListSql(input));
  if (!result || !Number.isSafeInteger(result.allCount)) throw Error("Unavailable unpaid cases");
  if (input.summary) return { allCount: result.allCount };
  const total=result.total??0;
  return { area:input.area,items:result.items??[],allCount:result.allCount,total,page:input.page,pageSize:input.pageSize,totalPages:Math.max(1,Math.ceil(total/input.pageSize)) };
}
export async function listUnpaidCasePayments(db: DB, input: UnpaidCaseQuery & { caseId: string }): Promise<UnpaidCasePaymentsPage> {
  const [result] = await db.$queryRaw<Array<{total:number;items:UnpaidCasePayment[]}>>(unpaidCasePaymentsSql(input));
  if (!result || !Number.isSafeInteger(result.total)) throw Error("Unavailable case payments");
  return {area:input.area,caseId:input.caseId,items:result.items,total:result.total,page:input.page,pageSize:input.pageSize,totalPages:Math.max(1,Math.ceil(result.total/input.pageSize))};
}
