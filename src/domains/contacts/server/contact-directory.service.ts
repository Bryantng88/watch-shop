import { legacyVendorRole, hasVendorTechnicalRole } from "@/domains/vendor/shared/vendor-business-roles";
import { Prisma } from "@prisma/client";
import { prisma } from "@/server/db/client";
import { contactInput, type ContactKind, type ContactPage, type DirectoryView, type DirectorySort, type VendorReadScope } from "../shared/contact-directory";
import { contactTransactionDirectoryRepo } from "./contact-transactions.repo";

export class ContactDirectoryError extends Error {
  constructor(message: string, public status = 400) { super(message); }
}
const select = { id: true, name: true, phone: true, email: true, address: true, updatedAt: true } as const;
export async function listContacts(kind: ContactKind, q: string, page: number, includeOrderCounts = false, view:DirectoryView="all",sort:DirectorySort="nameAsc",vendorScope?:VendorReadScope) {
  const pageSize = 30;
  const where = q ? { OR: ["name", "phone", "email"].map(field => ({ [field]: { contains: q, mode: "insensitive" as const } })) } : {};
  // A single database snapshot keeps the page count and rows consistent.
  return prisma.$transaction(async tx => {
    if((kind==="customers"&&includeOrderCounts)||(kind==="vendors"&&vendorScope))return await contactTransactionDirectoryRepo(tx,kind,q,page,view,sort,vendorScope) as ContactPage;
    const args = { where, orderBy: [{ name: "asc" as const }, { id: "asc" as const }], skip: (page - 1) * pageSize, take: pageSize, select };
    const items = kind === "customers" ? await tx.customer.findMany(args) : await tx.vendor.findMany({ ...args, select: { ...select, role: true, businessRoles: true, isActive: true } });
    const total = kind === "customers" ? await tx.customer.count({ where }) : await tx.vendor.count({ where });
    return { items, total, page, pageSize };
  }, { isolationLevel: Prisma.TransactionIsolationLevel.RepeatableRead });
}
export async function saveContact(raw: unknown) {
  const input = contactInput.parse(raw);
  const data = { name: input.name, phone: input.phone || null, email: input.email || null, address: input.address || null };
  const vendorSelect = { ...select, role: true, businessRoles: true, isActive: true, ...(input.bankName !== undefined ? {bankName:true as const} : {}), ...(input.bankAcc !== undefined ? {bankAcc:true as const} : {}) } as const;
  return prisma.$transaction(async tx => {
    // ReadCommitted gives the account check a fresh snapshot after any wait on the Vendor lock.
    // Vendor locks precede account locks in provisioning, re-enable and role edits.
    if (input.kind === "vendors" && input.id && input.businessRoles) await tx.$queryRaw`SELECT "id" FROM "Vendor" WHERE "id" = ${input.id} FOR UPDATE`;
    const previous = input.kind === "vendors" && input.id && input.businessRoles ? await tx.vendor.findUnique({ where: { id: input.id }, select: { role: true, businessRoles: true } }) : null;
    if (previous && hasVendorTechnicalRole(previous) && input.businessRoles && !input.businessRoles.includes("TECHNICAL")) {
      const account = await tx.vendorTechnicalAccount.findUnique({where:{vendorId:input.id},select:{isActive:true}});
      if(account?.isActive) throw new ContactDirectoryError("Khóa tài khoản đăng nhập của NCC trước khi bỏ vai trò Kỹ thuật.",409);
    }
    const vendorData = { ...data, ...(input.bankName !== undefined ? {bankName:input.bankName || null} : {}), ...(input.bankAcc !== undefined ? {bankAcc:input.bankAcc || null} : {}), ...(input.businessRoles ? { businessRoles: input.businessRoles, role: legacyVendorRole(input.businessRoles, previous?.role) } : {}) };
    if (input.kind === "customers" && input.phone) {
      const duplicate = await tx.customer.findFirst({ where: { phone: input.phone, ...(input.id ? { id: { not: input.id } } : {}) }, select: { id: true } });
      if (duplicate) {
        const current = input.id ? await tx.customer.findUnique({ where: { id: input.id }, select: { phone: true } }) : null;
        // Historical shared phone numbers must not block unrelated edits.
        if (!current || current.phone !== input.phone) throw new ContactDirectoryError("Số điện thoại đã thuộc một khách hàng khác.", 409);
      }
    }
    if (!input.id) {
      return input.kind === "customers" ? tx.customer.create({ data, select }) : tx.vendor.create({ data: vendorData, select: vendorSelect });
    }
    const where = { id: input.id, updatedAt: new Date(input.updatedAt!) };
    const result = input.kind === "customers" ? await tx.customer.updateMany({ where, data }) : await tx.vendor.updateMany({ where, data: vendorData });
    if (result.count !== 1) throw new ContactDirectoryError("Thông tin đã được thay đổi ở nơi khác. Tải lại liên hệ rồi kiểm tra bản đang sửa.", 409);
    return input.kind === "customers" ? tx.customer.findUniqueOrThrow({ where: { id: input.id }, select }) : tx.vendor.findUniqueOrThrow({ where: { id: input.id }, select: vendorSelect });
  }, { isolationLevel: input.kind === "vendors" ? Prisma.TransactionIsolationLevel.ReadCommitted : Prisma.TransactionIsolationLevel.Serializable });
}

