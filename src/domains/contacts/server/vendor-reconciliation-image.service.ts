import { prisma, type DB } from "@/server/db/client";
import {
  readPrivateVendorThumbnail,
  PrivateVendorThumbnailError,
} from "@/domains/media/server/private-vendor-thumbnail";
import {
  requireVendorReconciliation,
  VendorPortalError,
} from "@/domains/service/server/vendor-portal/vendor-portal-access";
import { reconciliationImageInput } from "../shared/vendor-reconciliation";
import { vendorReconciliationImageProductRepo } from "./vendor-reconciliation.repo";

async function resolveProduct(
  userId: string,
  input: ReturnType<typeof reconciliationImageInput.parse>,
  db: DB,
) {
  const account = await requireVendorReconciliation(db, userId);
  const vendor = await db.vendor.findUniqueOrThrow({
    where: { id: account.vendorId },
    select: { reconciliationCustomerId: true },
  });
  const id = await vendorReconciliationImageProductRepo(
    db,
    account.vendorId,
    vendor.reconciliationCustomerId,
    input,
  );
  if (!id)
    throw new VendorPortalError(
      "Không tìm thấy ảnh thuộc giao dịch của bạn.",
      404,
    );
  return id;
}
/** Both account and exact record/item ownership are checked before and after storage. */
export async function getVendorReconciliationImage(
  userId: string,
  raw: unknown,
  db: DB = prisma,
) {
  const input = reconciliationImageInput.parse(raw);
  const productId = await resolveProduct(userId, input, db);
  const product = await db.product.findUnique({
    where: { id: productId },
    select: {
      primaryImageUrl: true,
      storefrontImageKey: true,
      productImage: {
        where: { role: "INLINE" },
        take: 1,
        orderBy: [
          { isPrimary: "desc" },
          { sortOrder: "asc" },
          { createdAt: "desc" },
        ],
        select: { fileKey: true },
      },
    },
  });
  const key =
    product?.productImage[0]?.fileKey ||
    product?.primaryImageUrl ||
    product?.storefrontImageKey;
  if (!key) throw new VendorPortalError("Chưa có ảnh inline cho watch.", 404);
  let bytes: Buffer;
  try {
    bytes = await readPrivateVendorThumbnail(key, 160);
  } catch (error) {
    if (error instanceof PrivateVendorThumbnailError)
      throw new VendorPortalError(error.message, error.status);
    throw error;
  }
  if ((await resolveProduct(userId, input, db)) !== productId)
    throw new VendorPortalError("Giao dịch đã thay đổi.", 404);
  return bytes;
}
