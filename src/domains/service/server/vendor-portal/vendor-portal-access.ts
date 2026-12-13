import { hasVendorTechnicalRole } from "@/domains/vendor/shared/vendor-business-roles";
import { vendorPortalCapabilities } from "@/domains/vendor/shared/vendor-portal-capabilities";
import type { DB } from "@/server/db/client";
import { VENDOR_TECHNICAL_PERMISSION } from "../../shared/vendor-technical";

export class VendorPortalError extends Error {
  constructor(message: string, public readonly status = 400) { super(message); }
}

export async function vendorPortalIdentity(db: DB, userId: string) {
  return db.vendorTechnicalAccount.findUnique({
    where: { userId }, select: { userId: true, vendorId: true, isActive: true, reconciliationEnabled: true,
      vendor: { select: { isActive: true, name: true, role: true, businessRoles: true } },
      user: { select: { isActive: true, name: true, roles: { select: { permissions: { select: { code: true } } } } } },
    },
  });
}

export async function requireVendorPortalAccount(db: DB, userId: string) {
  const account = await vendorPortalIdentity(db, userId);
  if (!account?.isActive || !account.vendor.isActive || !hasVendorTechnicalRole(account.vendor) || !account.user.isActive
    || !account.user.roles.some(role => role.permissions.some(permission => permission.code === VENDOR_TECHNICAL_PERMISSION)))
    throw new VendorPortalError("Tài khoản kỹ thuật không còn quyền truy cập.", 403);
  return account;
}

/** Shared profile identity. Technical commands still use the stricter guard above. */
export async function requireVendorIdentity(db: DB, userId: string) {
  const account = await vendorPortalIdentity(db, userId);
  const access = vendorPortalCapabilities(account, account?.user.roles ?? [], account?.user.isActive ?? false);
  if (!account || (!access.technical && !access.reconciliation)) throw new VendorPortalError("Tài khoản không còn quyền truy cập.", 403);
  return { ...account, access };
}
export async function requireVendorReconciliation(db: DB, userId: string) {
  const account = await requireVendorIdentity(db, userId);
  if (!account.access.reconciliation) throw new VendorPortalError("Chưa được cấp quyền đối chiếu công nợ.", 403);
  return account;
}

export function vendorIssueScope(vendorId: string) {
  return { actionMode: "VENDOR" as const, vendorId, OR:[{vendorReportParentId:null},{vendorReportParent:{is:{vendorId:{not:vendorId}}}}] };
}

export async function lockVendorIssue(db: DB, userId: string, issueId: string) {
  // Use the same Vendor -> account order as role edits and account commands.
  const identity = await db.vendorTechnicalAccount.findUnique({where:{userId},select:{vendorId:true}});
  if(!identity) throw new VendorPortalError("Tài khoản kỹ thuật không còn quyền truy cập.",403);
  await db.$queryRaw`SELECT "id" FROM "Vendor" WHERE "id" = ${identity.vendorId} FOR SHARE`;
  // Revocation and reassignment serialize with writes, including privileged staff updates.
  await db.$queryRaw`SELECT "userId" FROM "VendorTechnicalAccount" WHERE "userId" = ${userId} FOR SHARE`;
  const account = await requireVendorPortalAccount(db, userId);
  await db.$queryRaw`SELECT "id" FROM "TechnicalIssue" WHERE "id" = ${issueId} AND "vendorId" = ${account.vendorId} AND "actionMode" = 'VENDOR' FOR UPDATE`;
  const issue = await db.technicalIssue.findFirst({ where: { id: issueId, ...vendorIssueScope(account.vendorId) }, select: { id: true, serviceRequestId:true, assessmentId:true, summary:true, updatedAt: true, executionStatus: true, isConfirmed: true, area: true, expectedWorkingDays: true, technicalDetailCatalogId: true } });
  if (!issue) throw new VendorPortalError("Không tìm thấy phiếu được giao.", 404);
  return { account, issue };
}
