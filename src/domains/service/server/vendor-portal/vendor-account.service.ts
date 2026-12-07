import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/server/db/client";
import { VENDOR_TECHNICAL_PERMISSION } from "../../shared/vendor-technical";
import { VendorPortalError } from "./vendor-portal-access";
import { assertInternalTechnicalActor } from "./vendor-technical.service";

const createInput = z.object({ email: z.string().trim().toLowerCase().email().max(254), name: z.string().trim().min(1).max(100), password: z.string().min(12).max(72) }).strict();
const updateInput = z.object({ isActive: z.boolean(), password: z.string().min(12).max(72).optional() }).strict();
const accountSelect = { userId: true, vendorId: true, isActive: true, user: { select: { email: true, name: true } } } as const;

export async function getVendorTechnicalAccount(vendorId: string) {
  return prisma.vendorTechnicalAccount.findUnique({ where: { vendorId }, select: accountSelect });
}

export async function createVendorTechnicalAccount(actorId: string, vendorId: string, raw: unknown) {
  await assertInternalTechnicalActor(actorId, true);
  const parsed = createInput.safeParse(raw);
  if (!parsed.success) throw new VendorPortalError("Cần tên, email hợp lệ và mật khẩu từ 12 đến 72 ký tự.");
  const { password, ...identity } = parsed.data;
  const passwordHash = await bcrypt.hash(password, 10);
  return prisma.$transaction(async tx => {
    const vendor = await tx.vendor.findFirst({ where: { id: vendorId, isActive: true }, select: { id: true } });
    if (!vendor) throw new VendorPortalError("Không tìm thấy vendor đang hoạt động.", 404);
    if (await tx.vendorTechnicalAccount.findUnique({ where: { vendorId } })) throw new VendorPortalError("Vendor đã có tài khoản kỹ thuật.", 409);
    if (await tx.user.findUnique({ where: { email: identity.email }, select: { id: true } })) throw new VendorPortalError("Email đã được sử dụng. Cần email riêng cho tài khoản vendor.", 409);
    const permission = await tx.permission.upsert({ where: { code: VENDOR_TECHNICAL_PERMISSION }, create: { code: VENDOR_TECHNICAL_PERMISSION, description: "Chỉ xử lý phiếu kỹ thuật đang giao cho vendor của tài khoản" }, update: {} });
    const role = await tx.role.upsert({ where: { name: "EXTERNAL_VENDOR_TECHNICIAN" },
      create: { name: "EXTERNAL_VENDOR_TECHNICIAN", description: "Tài khoản vendor kỹ thuật ngoài; không có quyền nội bộ", permissions: { connect: { id: permission.id } } },
      update: { permissions: { set: [{ id: permission.id }] } },
    });
    const user = await tx.user.create({ data: { ...identity, passwordHash, roles: { connect: { id: role.id } } }, select: { id: true } });
    return tx.vendorTechnicalAccount.create({ data: { userId: user.id, vendorId }, select: accountSelect });
  });
}

export async function updateVendorTechnicalAccount(actorId: string, vendorId: string, raw: unknown) {
  await assertInternalTechnicalActor(actorId, true);
  const parsed = updateInput.safeParse(raw);
  if (!parsed.success) throw new VendorPortalError("Thông tin tài khoản chưa hợp lệ.");
  const passwordHash = parsed.data.password ? await bcrypt.hash(parsed.data.password, 10) : null;
  return prisma.$transaction(async tx => {
    const account = await tx.vendorTechnicalAccount.findUnique({ where: { vendorId }, select: { userId: true } });
    if (!account) throw new VendorPortalError("Vendor chưa có tài khoản kỹ thuật.", 404);
    if (passwordHash) await tx.user.update({ where: { id: account.userId }, data: { passwordHash } });
    return tx.vendorTechnicalAccount.update({ where: { vendorId }, data: { isActive: parsed.data.isActive }, select: accountSelect });
  });
}
