import {NextRequest,NextResponse} from "next/server";
import {ZodError} from "zod";
import {getCurrentUser} from "@/server/auth/getCurrentUser";
import {vendorTransactionsAccess} from "@/domains/contacts/shared/contact-access";
import {getVendorTechnicalInsights} from "@/domains/contacts/server/vendor-technical-insights.service";
import {ContactDirectoryError} from "@/domains/contacts/server/contact-directory.service";
export const dynamic="force-dynamic";
export async function GET(request:NextRequest,context:{params:Promise<{id:string}>}){
 const user=await getCurrentUser();
 if(!user)return NextResponse.json({error:"Chưa đăng nhập."},{status:401});
 const scope=vendorTransactionsAccess(user);
 if(!scope?.services)return NextResponse.json({error:"Không có quyền xem chi phí kỹ thuật."},{status:403});
 const {id}=await context.params;
 if(!id.trim()||id.length>100)return NextResponse.json({error:"Nhà cung cấp không hợp lệ."},{status:400});
 try{
  const result=await getVendorTechnicalInsights(id,Object.fromEntries(request.nextUrl.searchParams),scope);
  return result?NextResponse.json(result,{headers:{"Cache-Control":"no-store"}}):NextResponse.json({error:"Không tìm thấy nhà cung cấp."},{status:404});
 }catch(error){
  if(error instanceof ZodError)return NextResponse.json({error:"Bộ lọc không hợp lệ."},{status:400});
  if(error instanceof ContactDirectoryError)return NextResponse.json({error:error.message},{status:error.status});
  return NextResponse.json({error:"Không tải được thống kê chi phí. Vui lòng thử lại."},{status:500});
 }
}
