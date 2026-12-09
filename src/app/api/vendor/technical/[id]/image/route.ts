import { getVendorWatchImage } from "@/domains/service/server/vendor-portal/vendor-watch-image.service";
import { vendorRequestUser, vendorPortalResponseError } from "@/domains/service/server/vendor-portal/vendor-portal-http";
export async function GET(_request:Request,{params}:{params:Promise<{id:string}>}) {
  try {const user=await vendorRequestUser();const {id}=await params;
    const bytes=await getVendorWatchImage(user.id,id);
    return new Response(new Uint8Array(bytes),{headers:{"Content-Type":"image/webp","Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"}});
  } catch(error) {return vendorPortalResponseError(error);}
}
