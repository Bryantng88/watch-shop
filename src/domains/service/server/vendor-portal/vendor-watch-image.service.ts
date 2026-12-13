import { readPrivateVendorThumbnail, PrivateVendorThumbnailError } from "@/domains/media/server/private-vendor-thumbnail";
import { prisma } from "@/server/db/client";
import { requireVendorPortalAccount, vendorIssueScope, VendorPortalError } from "./vendor-portal-access";

/** No caller-selected key, URL or product ID crosses this boundary. */
export async function getVendorWatchImage(userId: string, issueId: string) {
  const account = await requireVendorPortalAccount(prisma,userId);
  const where = {id:issueId,...vendorIssueScope(account.vendorId)};
  const issue = await prisma.technicalIssue.findFirst({where,select:{
    serviceRequest:{select:{product:{select:{
      primaryImageUrl:true,storefrontImageKey:true,
      productImage:{take:1,orderBy:[{isPrimary:"desc"},{sortOrder:"asc"}],select:{fileKey:true}}
    }}}}
  }});

  const product = issue?.serviceRequest.product;
  if (!product) throw new VendorPortalError("Không tìm thấy ảnh của phiếu được giao.",404);
  const key = product.productImage[0]?.fileKey || product.primaryImageUrl || product.storefrontImageKey || "";
  let result:Buffer;
  try {result=await readPrivateVendorThumbnail(key);}
  catch(error){if(error instanceof PrivateVendorThumbnailError)throw new VendorPortalError(error.message,error.status);throw error;}
  await requireVendorPortalAccount(prisma,userId);
  if(!await prisma.technicalIssue.count({where}))throw new VendorPortalError("Phiếu đã đổi người xử lý.",404);
  return result;
}
