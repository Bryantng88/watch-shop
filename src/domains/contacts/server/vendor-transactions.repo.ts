import { Prisma } from "@prisma/client";
import type { DB } from "@/server/db/client";
import type {
  DirectoryView,
  VendorReadScope,
  VendorTransaction,
  VendorTransactionCounts,
} from "../shared/contact-directory";
import type {
  VendorDirectionSummary,
  VendorTransactionQuery,
} from "../shared/vendor-transactions";
import {
  contactTransactionsSql,
  transactionViewSql,
} from "./contact-transactions.repo";

type VendorRow = Omit<VendorTransaction, "href"> & { targetId: string };
export type VendorTransactionRead = {
  items: VendorRow[];
  total: number;
  transactionCounts: VendorTransactionCounts;
  totalsByCurrency: Array<{ currency: string; value: number | null }>;
  directionSummaries: VendorDirectionSummary[];
};
/** Same scoped source snapshot for rows, paid/remaining values and summaries. */
export async function vendorTransactionsRepo(
  db: DB,
  id: string,
  page: number,
  pageSize: number,
  view: DirectoryView,
  scope: VendorReadScope,
  query: VendorTransactionQuery,
): Promise<VendorTransactionRead> {
  const source =
    query.source === "all"
      ? Prisma.sql`TRUE`
      : Prisma.sql`t.kind=${query.source}`;
  const direction =
    query.direction === "all"
      ? Prisma.sql`TRUE`
      : Prisma.sql`t.direction=${query.direction}`;
  const search = query.q
    ? Prisma.sql`(t."refNo" ILIKE ${`%${query.q}%`} OR t.title ILIKE ${`%${query.q}%`} OR (t.kind IN ('ACQUISITION','CONSIGNMENT') AND EXISTS (SELECT 1 FROM "AcquisitionItem" ai WHERE ai."acquisitionId"=t.id AND ai."productTitle" ILIKE ${`%${query.q}%`})))`
    : Prisma.sql`TRUE`;
  const rows = await db.$queryRaw<{ data: VendorTransactionRead }[]>(Prisma.sql`
    WITH transactions AS (${contactTransactionsSql("vendors", scope)}),
    selected AS (SELECT t.* FROM transactions t WHERE t."contactId"=${id} AND ${transactionViewSql(view)} AND ${source} AND ${direction} AND ${search}),
    paged AS (SELECT * FROM selected ORDER BY "createdAt" DESC,kind,id DESC LIMIT ${pageSize} OFFSET ${(page - 1) * pageSize}),
    directions AS (SELECT direction,currency,COUNT(*)::int AS count,
      CASE WHEN BOOL_OR(total IS NULL) OR currency='MIXED' THEN NULL ELSE SUM(total) END AS total,
      CASE WHEN currency='MIXED' THEN NULL ELSE COALESCE(SUM("paidAmount"),0) END AS paid,
      CASE WHEN currency='MIXED' THEN NULL ELSE COALESCE(SUM("remainingAmount"),0) END AS remaining,
      COUNT(*) FILTER(WHERE NOT cancelled AND status<>'DRAFT' AND total IS NULL)::int AS unpriced,
      COUNT(*) FILTER(WHERE NOT cancelled AND status='DRAFT')::int AS drafts
      FROM selected GROUP BY direction,currency)
    SELECT jsonb_build_object(
      'items',COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p."createdAt" DESC,p.kind,p.id DESC) FROM paged p),'[]'::jsonb),
      'total',(SELECT COUNT(*)::int FROM selected),
      'transactionCounts',(SELECT jsonb_build_object('acquisitions',COUNT(*) FILTER(WHERE kind='ACQUISITION'),'technicalIssues',COUNT(*) FILTER(WHERE kind='TECHNICAL_ISSUE'),'consignments',COUNT(*) FILTER(WHERE kind='CONSIGNMENT'),'services',COUNT(*) FILTER(WHERE kind='SERVICE')) FROM selected),
      'totalsByCurrency',COALESCE((SELECT jsonb_agg(x ORDER BY x.currency) FROM (SELECT currency,CASE WHEN BOOL_OR(total IS NULL) THEN NULL ELSE SUM(total) END AS value FROM selected GROUP BY currency) x),'[]'::jsonb),
      'directionSummaries',COALESCE((SELECT jsonb_agg(to_jsonb(d) ORDER BY direction DESC,currency) FROM directions d),'[]'::jsonb)
    ) AS data`);
  return rows[0].data;
}
