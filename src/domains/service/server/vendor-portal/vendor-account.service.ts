import { VENDOR_RECONCILIATION_PERMISSION } from "@/domains/vendor/shared/vendor-portal-capabilities";
import { expandPermissions } from "@/server/auth/permission-implications";
import { vendorPasswordInput } from "../../shared/vendor-account";
import { hasVendorTechnicalRole } from "@/domains/vendor/shared/vendor-business-roles";
import {
  usernameInput,
  optionalAccountEmail,
} from "@/domains/user/shared/login-identity";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/server/db/client";
import { VENDOR_TECHNICAL_PERMISSION } from "../../shared/vendor-technical";
import { VendorPortalError } from "./vendor-portal-access";
import { assertInternalTechnicalActor } from "./vendor-technical.service";

const createInput = z
  .object({
    username: usernameInput,
    email: optionalAccountEmail,
    password: vendorPasswordInput,
    reconciliation: z.boolean().default(false),
    customerId: z.string().min(1).max(100).nullable().optional(),
  })
  .strict();
const updateInput = z
  .object({
    username: usernameInput.optional(),
    isActive: z.boolean(),
    password: vendorPasswordInput.optional(),
    reconciliation: z.boolean().optional(),
    customerId: z.string().min(1).max(100).nullable().optional(),
  })
  .strict();
const accountSelect = {
  userId: true,
  vendorId: true,
  isActive: true,
  reconciliationEnabled: true,
  vendor: {
    select: {
      reconciliationCustomerId: true,
      reconciliationCustomer: { select: { id: true, name: true, phone: true } },
    },
  },
  user: {
    select: {
      username: true,
      email: true,
      name: true,
      roles: {
        select: { name: true, permissions: { select: { code: true } } },
      },
    },
  },
} as const;

export async function getVendorTechnicalAccount(vendorId: string) {
  return prisma.vendorTechnicalAccount.findUnique({
    where: { vendorId },
    select: accountSelect,
  });
}

export async function createVendorTechnicalAccount(
  actorId: string,
  vendorId: string,
  raw: unknown,
) {
  await assertInternalTechnicalActor(actorId, true);
  const parsed = createInput.safeParse(raw);
  if (!parsed.success)
    throw new VendorPortalError(
      "Cần username hợp lệ và mật khẩu từ 6 ký tự (tối đa 72 byte).",
    );
  const { password, ...identity } = parsed.data;
  if (parsed.data.reconciliation || parsed.data.customerId !== undefined)
    await assertReconciliationManager(actorId);
  const passwordHash = await bcrypt.hash(password, 10);
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Vendor" WHERE "id" = ${vendorId} FOR UPDATE`;
    const vendor = await tx.vendor.findFirst({
      where: { id: vendorId, isActive: true },
      select: { id: true, name: true, role: true, businessRoles: true },
    });
    if (!vendor)
      throw new VendorPortalError("Không tìm thấy vendor đang hoạt động.", 404);
    if (!hasVendorTechnicalRole(vendor) && !parsed.data.reconciliation)
      throw new VendorPortalError(
        "Cần bật quyền đối chiếu công nợ cho tài khoản mua bán.",
        403,
      );
    if (await tx.vendorTechnicalAccount.findUnique({ where: { vendorId } }))
      throw new VendorPortalError("Vendor đã có tài khoản kỹ thuật.", 409);
    if (
      identity.email &&
      (await tx.user.findUnique({
        where: { email: identity.email },
        select: { id: true },
      }))
    )
      throw new VendorPortalError(
        "Email đã được sử dụng. Cần email riêng cho tài khoản vendor.",
        409,
      );
    if (
      await tx.user.findUnique({
        where: { username: identity.username },
        select: { id: true },
      })
    )
      throw new VendorPortalError("Username đã được sử dụng.", 409);
    const roles: { id: string }[] = [];
    if (hasVendorTechnicalRole(vendor)) {
      const permission = await tx.permission.upsert({
        where: { code: VENDOR_TECHNICAL_PERMISSION },
        create: { code: VENDOR_TECHNICAL_PERMISSION },
        update: {},
      });
      const role = await tx.role.upsert({
        where: { name: "EXTERNAL_VENDOR_TECHNICIAN" },
        create: {
          name: "EXTERNAL_VENDOR_TECHNICIAN",
          permissions: { connect: { id: permission.id } },
        },
        update: { permissions: { set: [{ id: permission.id }] } },
      });
      roles.push({ id: role.id });
    }
    if (parsed.data.reconciliation)
      roles.push({ id: (await reconciliationRole(tx)).id });
    if (parsed.data.customerId !== undefined)
      await linkCustomer(tx, vendorId, parsed.data.customerId);
    const user = await tx.user.create({
      data: {
        username: identity.username,
        email: identity.email || null,
        name: vendor.name,
        passwordHash,
        roles: { connect: roles },
      },
      select: { id: true },
    });
    return tx.vendorTechnicalAccount.create({
      data: {
        userId: user.id,
        vendorId,
        reconciliationEnabled: parsed.data.reconciliation,
      },
      select: accountSelect,
    });
  });
}

export async function updateVendorTechnicalAccount(
  actorId: string,
  vendorId: string,
  raw: unknown,
) {
  await assertInternalTechnicalActor(actorId, true);
  const parsed = updateInput.safeParse(raw);
  if (!parsed.success)
    throw new VendorPortalError("Thông tin tài khoản chưa hợp lệ.");
  if (
    parsed.data.reconciliation !== undefined ||
    parsed.data.customerId !== undefined
  )
    await assertReconciliationManager(actorId);
  const passwordHash = parsed.data.password
    ? await bcrypt.hash(parsed.data.password, 10)
    : null;
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "Vendor" WHERE "id" = ${vendorId} FOR UPDATE`;
    const vendor = await tx.vendor.findUnique({
      where: { id: vendorId },
      select: { isActive: true, role: true, businessRoles: true },
    });
    if (!vendor) throw new VendorPortalError("Không tìm thấy NCC.", 404);
    if (parsed.data.isActive && !vendor.isActive)
      throw new VendorPortalError(
        "NCC cần đang hoạt động để mở truy cập.",
        403,
      );
    await tx.$queryRaw`SELECT "userId" FROM "VendorTechnicalAccount" WHERE "vendorId" = ${vendorId} FOR UPDATE`;
    const account = await tx.vendorTechnicalAccount.findUnique({
      where: { vendorId },
      select: { userId: true, reconciliationEnabled: true },
    });
    if (!account)
      throw new VendorPortalError("Vendor chưa có tài khoản kỹ thuật.", 404);
    const isActive = parsed.data.reconciliation === false && !hasVendorTechnicalRole(vendor)
      ? false : parsed.data.isActive;
    if (isActive && !hasVendorTechnicalRole(vendor) && !(parsed.data.reconciliation ?? account.reconciliationEnabled))
      throw new VendorPortalError("NCC chưa có quyền kỹ thuật hoặc đối chiếu công nợ để mở truy cập.",403);
    if (
      parsed.data.username &&
      (await tx.user.findFirst({
        where: { username: parsed.data.username, id: { not: account.userId } },
        select: { id: true },
      }))
    )
      throw new VendorPortalError("Username đã được sử dụng.", 409);
    if (parsed.data.customerId !== undefined)
      await linkCustomer(tx, vendorId, parsed.data.customerId);
    if (parsed.data.reconciliation !== undefined) {
      const role = await reconciliationRole(tx);
      await tx.user.update({
        where: { id: account.userId },
        data: {
          roles: parsed.data.reconciliation
            ? { connect: { id: role.id } }
            : { disconnect: { id: role.id } },
        },
      });
    }
    if (passwordHash || parsed.data.username)
      await tx.user.update({
        where: { id: account.userId },
        data: {
          ...(passwordHash ? { passwordHash } : {}),
          ...(parsed.data.username ? { username: parsed.data.username } : {}),
        },
      });
    return tx.vendorTechnicalAccount.update({
      where: { vendorId },
      data: {
        isActive,
        ...(parsed.data.reconciliation !== undefined
          ? { reconciliationEnabled: parsed.data.reconciliation }
          : {}),
      },
      select: accountSelect,
    });
  });
}

async function reconciliationRole(db: import("@/server/db/client").DB) {
  const permission = await db.permission.upsert({
    where: { code: VENDOR_RECONCILIATION_PERMISSION },
    create: {
      code: VENDOR_RECONCILIATION_PERMISSION,
      description: "Chỉ đọc đối chiếu công nợ của vendor liên kết",
    },
    update: {},
  });
  return db.role.upsert({
    where: { name: "EXTERNAL_VENDOR_RECONCILIATION" },
    create: {
      name: "EXTERNAL_VENDOR_RECONCILIATION",
      permissions: { connect: { id: permission.id } },
    },
    update: { permissions: { set: [{ id: permission.id }] } },
  });
}
async function linkCustomer(
  db: import("@/server/db/client").DB,
  vendorId: string,
  customerId: string | null,
) {
  if (
    customerId &&
    !(await db.customer.findUnique({
      where: { id: customerId },
      select: { id: true },
    }))
  )
    throw new VendorPortalError("Không tìm thấy khách hàng được chọn.", 404);
  if (
    customerId &&
    (await db.vendor.findFirst({
      where: { reconciliationCustomerId: customerId, id: { not: vendorId } },
      select: { id: true },
    }))
  )
    throw new VendorPortalError(
      "Khách hàng này đã liên kết với vendor khác.",
      409,
    );
  await db.vendor.update({
    where: { id: vendorId },
    data: { reconciliationCustomerId: customerId },
  });
}
export async function assertReconciliationManager(actorId: string) {
  await assertInternalTechnicalActor(actorId, true);
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: actorId },
    select: {
      roles: {
        select: { name: true, permissions: { select: { code: true } } },
      },
    },
  });
  if (user.roles.some((role) => role.name === "ADMIN")) return;
  const permissions = expandPermissions(
    user.roles.flatMap((role) => role.permissions.map((p) => p.code)),
  );
  if (
    ![
      "PAYMENT_VIEW_ALL",
      "ACQUISITION_VIEW_ALL",
      "ORDER_VIEW",
      "CUSTOMER_VIEW",
    ].every((p) => permissions.has(p))
  )
    throw new VendorPortalError(
      "Cần quyền tài chính và mua bán để cấp đối chiếu công nợ.",
      403,
    );
}
