import { NextResponse } from "next/server";
import { prisma } from "@/server/db/client";
import { authorizePaymentOwner } from "@/domains/payment/server/payment-access.service";
import { parseUnpaidCaseQuery,UNPAID_CASE_SCOPES } from "@/domains/payment/shared/unpaid-cases";
import { listUnpaidCases,listUnpaidCasePayments } from "@/domains/payment/server/unpaid-cases.repo";

const headers={"Cache-Control":"private, no-store"};
export async function GET(req:Request){
  const input=parseUnpaidCaseQuery(new URL(req.url).searchParams);
  if(!input)return NextResponse.json({error:"Bộ lọc hồ sơ không hợp lệ."},{status:400,headers});
  try{
    const access=await authorizePaymentOwner(UNPAID_CASE_SCOPES[input.area],"VIEW");
    if(!access.ok)return NextResponse.json({error:access.status===401?"Vui lòng đăng nhập.":"Bạn không có quyền xem thanh toán của nghiệp vụ này."},{status:access.status,headers});
    const data=input.caseId?await listUnpaidCasePayments(prisma,{...input,caseId:input.caseId}):await listUnpaidCases(prisma,input);
    return NextResponse.json(data,{headers});
  }catch{
    return NextResponse.json({error:"Chưa tải được hồ sơ chưa thanh toán. Vui lòng thử lại."},{status:503,headers});
  }
}
