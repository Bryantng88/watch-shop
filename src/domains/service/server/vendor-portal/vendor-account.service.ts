import { vendorPasswordInput } from "../../shared/vendor-account";
import { hasVendorTechnicalRole } from "@/domains/vendor/shared/vendor-business-roles";
import { usernameInput, optionalAccountEmail } from "@/domains/user/shared/login-identity";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/server/db/client";
import { VENDOR_TECHNICAL_PERMISSION } from "../../shared/vendor-technical";
import { VendorPortalError } from "./vendor-portal-access";
import { assertInternalTechnicalActor } from "./vendor-technical.service";

const createInput = z.object({ username: usernameInput, email: optionalAccountEmail, password: vendorPasswordInput }).strict();
const updateInput = z.object({ username: usernameInput.optional(), isActive: z.boolean(), password: vendorPasswordInput.optional() }).strict();
const accountSelect = { userId: true, vendorId: true, isActive: true, user: { select: { username: true, email: true, name: true } } } as const;

export async function getVendorTechnicalAccount(vendorId: string) {
  return prisma.vendorTechnicalAccount.findUnique({ where: { vendorId }, select: accountSelect });
}

export async function createVendorTechnicalAccount(actorId: string, vendorId: string, raw: unknown) {
  await assertInternalTechnicalActor(actorId, true);
  const parsed = createInput.safeParse(raw);
  if (!parsed.success) throw new VendorPortalError("Cần username hợp lệ và mật khẩu từ 6 ký tự (tối đa 72 byte).");
  const { password, ...identity } = parsed.data;
  const passwordHash = await bcrypt.hash(password, 10);
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "Vendor" WHERE "id" = ${vendorId} FOR UPDATE`;
    const vendor = await tx.vendor.findFirst({ where: { id: vendorId, isActive: true }, select: { id: true, name: true, role: true, businessRoles: true } });
    if (!vendor) throw new VendorPortalError("Không tìm thấy vendor đang hoạt động.", 404);
    if (!hasVendorTechnicalRole(vendor)) throw new VendorPortalError("Chỉ NCC có vai trò Kỹ thuật mới được tạo tài khoản đăng nhập.", 403);
    if (await tx.vendorTechnicalAccount.findUnique({ where: { vendorId } })) throw new VendorPortalError("Vendor đã có tài khoản kỹ thuật.", 409);
    if (identity.email && await tx.user.findUnique({ where: { email: identity.email }, select: { id: true } })) throw new VendorPortalError("Email đã được sử dụng. Cần email riêng cho tài khoản vendor.", 409);
    if (await tx.user.findUnique({ where: { username: identity.username }, select: { id: true } })) throw new VendorPortalError("Username đã được sử dụng.", 409);
    const permission = await tx.permission.upsert({ where: { code: VENDOR_TECHNICAL_PERMISSION }, create: { code: VENDOR_TECHNICAL_PERMISSION, description: "Chỉ xử lý phiếu kỹ thuật đang giao cho vendor của tài khoản" }, update: {} });
    const role = await tx.role.upsert({ where: { name: "EXTERNAL_VENDOR_TECHNICIAN" },
      create: { name: "EXTERNAL_VENDOR_TECHNICIAN", description: "Tài khoản vendor kỹ thuật ngoài; không có quyền nội bộ", permissions: { connect: { id: permission.id } } },
      update: { permissions: { set: [{ id: permission.id }] } },
    });
    const user = await tx.user.create({ data: { username: identity.username, email: identity.email || null, name: vendor.name, passwordHash, roles: { connect: { id: role.id } } }, select: { id: true } });
    return tx.vendorTechnicalAccount.create({ data: { userId: user.id, vendorId }, select: accountSelect });
  });
}

export async function updateVendorTechnicalAccount(actorId: string, vendorId: string, raw: unknown) {
  await assertInternalTechnicalActor(actorId, true);
  const parsed = updateInput.safeParse(raw);
  if (!parsed.success) throw new VendorPortalError("Thông tin tài khoản chưa hợp lệ.");
  const passwordHash = parsed.data.password ? await bcrypt.hash(parsed.data.password, 10) : null;
  return prisma.$transaction(async tx => {
    await tx.$queryRaw`SELECT "id" FROM "Vendor" WHERE "id" = ${vendorId} FOR UPDATE`;
    const vendor = await tx.vendor.findUnique({where:{id:vendorId},select:{isActive:true,role:true,businessRoles:true}});
    if (!vendor) throw new VendorPortalError("Không tìm thấy NCC.",404);
    if (parsed.data.isActive && (!vendor.isActive || !hasVendorTechnicalRole(vendor))) throw new VendorPortalError("NCC cần đang hoạt động và có vai trò Kỹ thuật để mở truy cập.",403);
    await tx.$queryRaw`SELECT "userId" FROM "VendorTechnicalAccount" WHERE "vendorId" = ${vendorId} FOR UPDATE`;
    const account = await tx.vendorTechnicalAccount.findUnique({ where: { vendorId }, select: { userId: true } });
    if (!account) throw new VendorPortalError("Vendor chưa có tài khoản kỹ thuật.", 404);
    if (parsed.data.username && await tx.user.findFirst({where:{username:parsed.data.username,id:{not:account.userId}},select:{id:true}})) throw new VendorPortalError("Username đã được sử dụng.",409);
    if (passwordHash || parsed.data.username) await tx.user.update({ where: { id: account.userId }, data: { ...(passwordHash ? {passwordHash} : {}), ...(parsed.data.username ? {username:parsed.data.username} : {}) } });
    return tx.vendorTechnicalAccount.update({ where: { vendorId }, data: { isActive: parsed.data.isActive }, select: accountSelect });
  });
}

