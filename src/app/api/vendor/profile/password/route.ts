import { NextResponse } from "next/server";
import { changeVendorPassword } from "@/domains/service/server/vendor-portal/vendor-profile.service";
import { assertVendorMutationOrigin, readVendorJson, vendorPortalResponseError, vendorRequestUser } from "@/domains/service/server/vendor-portal/vendor-portal-http";
export async function POST(request:Request){try{
  assertVendorMutationOrigin(request);const user=await vendorRequestUser();
  await changeVendorPassword(user.id,await readVendorJson(request,4096));return NextResponse.json({ok:true},{headers:{"Cache-Control":"no-store"}});
}catch(error){return vendorPortalResponseError(error);}}
