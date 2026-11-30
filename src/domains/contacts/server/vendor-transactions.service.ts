import { Prisma } from "@prisma/client";
import { prisma, type DB } from "@/server/db/client";
import type { DirectoryView, VendorReadScope, VendorTransaction, VendorTransactionPage, VendorDetailContact } from "../shared/contact-directory";
import { contactTransactionsSql, transactionViewSql } from "./contact-transactions.repo";

export async function getVendorDetail(id:string,financial=false,notes=false,db:DB=prisma):Promise<VendorDetailContact|null> {
  const row=await db.vendor.findUnique({where:{id},select:{id:true,name:true,phone:true,email:true,address:true,role:true,isActive:true,isAuthorized:true,createdAt:true,updatedAt:true,...(financial?{bankName:true,bankAcc:true}:{}),...(notes?{note:true}:{})}});
  return row?{...row,createdAt:row.createdAt.toISOString(),updatedAt:row.updatedAt.toISOString()}:null;
}
export async function getVendorTransactions(id:string,page:number,view:DirectoryView,scope:VendorReadScope,db:DB=prisma):Promise<VendorTransactionPage|null> {
  const read=async(tx:DB)=>{
    if(!await tx.vendor.findUnique({where:{id},select:{id:true}}))return null;
    type Row={id:string;kind:VendorTransaction["kind"];refNo:string;createdAt:string;status:string;total:number|null;currency:string;settled:boolean;cancelled:boolean;direction:"IN"|"OUT";title:string;targetId:string};
    const rows=await tx.$queryRaw<{data:{items:Row[];total:number;totalsByCurrency:{currency:string;value:number|null}[];transactionCounts:NonNullable<VendorTransactionPage["transactionCounts"]>}}[]>(Prisma.sql`WITH transactions AS (${contactTransactionsSql("vendors",scope)}),
      selected AS (SELECT t.* FROM transactions t WHERE t."contactId"=${id} AND ${transactionViewSql(view)}),
      paged AS (SELECT * FROM selected ORDER BY "createdAt" DESC,kind,id DESC LIMIT 10 OFFSET ${(page-1)*10})
      SELECT jsonb_build_object('items',COALESCE((SELECT jsonb_agg(to_jsonb(p) ORDER BY p."createdAt" DESC,p.kind,p.id DESC) FROM paged p),'[]'::jsonb),
      'total',(SELECT COUNT(*)::int FROM selected),'transactionCounts',(SELECT jsonb_build_object('acquisitions',COUNT(*) FILTER(WHERE kind='ACQUISITION'),'technicalIssues',COUNT(*) FILTER(WHERE kind='TECHNICAL_ISSUE'),'consignments',COUNT(*) FILTER(WHERE kind='CONSIGNMENT'),'services',COUNT(*) FILTER(WHERE kind='SERVICE')) FROM selected),'totalsByCurrency',COALESCE((SELECT jsonb_agg(x ORDER BY x.currency) FROM (SELECT currency,CASE WHEN BOOL_OR(total IS NULL) THEN NULL ELSE SUM(total) END AS value FROM selected GROUP BY currency) x),'[]'::jsonb)) AS data`);
    const result=rows[0].data;
    return {page,pageSize:10,total:result.total,totalsByCurrency:result.totalsByCurrency,transactionCounts:result.transactionCounts,items:result.items.map(row=>({id:row.id,kind:row.kind,refNo:row.refNo,createdAt:row.createdAt,status:row.status,total:row.total,currency:row.currency,settled:row.settled,cancelled:row.cancelled,direction:row.direction,title:row.title,
      href:row.kind==="CONSIGNMENT"?`/admin/consignments?id=${encodeURIComponent(row.targetId)}`:row.kind==="ACQUISITION"?`/admin/acquisitions?focus=${encodeURIComponent(row.targetId)}`:`/admin/services/${encodeURIComponent(row.targetId)}/technical`,
    }))};
  };
  return db===prisma?prisma.$transaction(read,{isolationLevel:Prisma.TransactionIsolationLevel.RepeatableRead}):read(db);
}
