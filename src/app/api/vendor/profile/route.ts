import { NextResponse } from "next/server";
import { getVendorProfile, updateVendorProfile } from "@/domains/service/server/vendor-portal/vendor-profile.service";
import { assertVendorMutationOrigin, readVendorJson, vendorPortalResponseError, vendorRequestUser } from "@/domains/service/server/vendor-portal/vendor-portal-http";
export async function GET(){try{const user=await vendorRequestUser();return NextResponse.json({profile:await getVendorProfile(user.id)},{headers:{"Cache-Control":"no-store"}});}catch(error){return vendorPortalResponseError(error);}}
export async function PATCH(request:Request){try{
  assertVendorMutationOrigin(request);const user=await vendorRequestUser();
  return NextResponse.json({profile:await updateVendorProfile(user.id,await readVendorJson(request,360000))},{headers:{"Cache-Control":"no-store"}});
}catch(error){return vendorPortalResponseError(error);}}
