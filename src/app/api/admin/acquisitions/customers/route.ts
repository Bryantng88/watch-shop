import { NextRequest, NextResponse } from "next/server";
import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/client";
import { requireAnyPermissionApi } from "@/server/auth/requirePermissionApi";
import { PERMISSIONS as P } from "@/constants/permissions";
import { customerSellerAccess } from "@/domains/acquisition/server/customer-seller-access";
export async function GET(request:NextRequest) {
  const user=await requireAnyPermissionApi([P.WATCH_ACQUISITION_CREATE,P.ACQUISITION_CREATE_ALL]);
  if(user instanceof Response)return user;
  if(!customerSellerAccess(user,{customerId:true}))return NextResponse.json({error:"Không có quyền xem khách hàng."},{status:403});
  const q=(request.nextUrl.searchParams.get("q")||"").trim();
  if(q.length>100)return NextResponse.json({error:"Từ khóa quá dài."},{status:400});
  if(q.length<2)return NextResponse.json({items:[]},{headers:{"Cache-Control":"private, no-store"}});
  const digits=q.replace(/\D/g,"");
  const items=await prisma.$queryRaw(Prisma.sql`SELECT id,name,phone,NULLIF(concat_ws(', ',address,ward,district,city),'') AS address FROM "Customer" WHERE name ILIKE ${`%${q}%`} OR phone ILIKE ${`%${q}%`} ${digits.length>=3?Prisma.sql`OR regexp_replace(COALESCE(phone,''),'[^0-9]','','g') LIKE ${`%${digits}%`}`:Prisma.empty} ORDER BY name,id LIMIT 15`);
  return NextResponse.json({items},{headers:{"Cache-Control":"private, no-store"}});
}
