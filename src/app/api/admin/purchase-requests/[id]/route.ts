import { NextResponse } from "next/server";
import { requirePermissionApi } from "@/server/auth/requirePermissionApi";
import { PERMISSIONS } from "@/constants/permissions";
import { getPurchaseRequestWorkDetail } from "@/domains/purchase-request/server/purchase-request-work-detail.service";
export async function GET(_request:Request,context:{params:Promise<{id:string}>}) {
  const auth=await requirePermissionApi(PERMISSIONS.ORDER_VIEW);
  if(auth instanceof Response)return auth;
  const row=await getPurchaseRequestWorkDetail((await context.params).id);
  if(!row)return NextResponse.json({error:"Không tìm thấy yêu cầu mua hàng."},{status:404});
  const admin=auth.roles.includes("ADMIN");
  return NextResponse.json({...row,canUpdate:admin||auth.permissions.includes(PERMISSIONS.ORDER_UPDATE),canCreateOrder:admin||auth.permissions.includes(PERMISSIONS.ORDER_CREATE)},{headers:{"Cache-Control":"no-store"}});
}
