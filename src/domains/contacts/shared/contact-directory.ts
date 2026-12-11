import { VENDOR_BUSINESS_ROLES } from "@/domains/vendor/shared/vendor-business-roles";
import type { VendorDirectionSummary } from "./vendor-transactions";
import { z } from "zod";

export type ContactKind = "customers" | "vendors";
export type DirectoryView = "all" | "open" | "completed" | "unpaid" | "paid";
export type DirectorySort = "nameAsc" | "ordersAsc" | "ordersDesc";
export type VendorReadScope = {acquisitions: "all" | "watch" | "accessory" | "inventory" | "none"; services: boolean};
export function validDirectoryView(kind: ContactKind, value: string): value is DirectoryView { return (kind === "customers" ? ["all","open","completed"] : ["all","unpaid","paid"]).includes(value); }
export type VendorTransactionCounts = {acquisitions:number;technicalIssues:number;consignments:number;services:number};
export function vendorSourceSummary(counts:VendorTransactionCounts){return [[counts.acquisitions,"phiếu nhập"],[counts.technicalIssues,"TI"],[counts.consignments,"ký gửi"],[counts.services,"dịch vụ"]].filter(([n])=>Number(n)>0).map(([n,label])=>`${Number(n).toLocaleString("vi-VN")} ${label}`).join(" · ");}
export type ContactTransactionSummary = {open:number;completed:number;cancelled:number;pending:number;partial:number;unpriced:number;review:number;draft:number};
export type DirectoryContact = {
  transactionSummary?: ContactTransactionSummary;
  transactionCounts?: VendorTransactionCounts;
  id: string; name: string; phone: string | null; email: string | null;
  bankName?: string | null; bankAcc?: string | null;
  address: string | null; updatedAt: string; role?: string; businessRoles?: string[]; isActive?: boolean; orderCount?: number; totalOrderValue?: number | null; orderCurrency?: string | null;
};
export type CustomerDetailContact = DirectoryContact & {ward: string | null; district: string | null; city: string | null; createdAt: string};
export type VendorDetailContact = DirectoryContact & {createdAt: string;isAuthorized:boolean;bankName?:string|null;bankAcc?:string|null;note?:string|null};
export type ContactPage = { items: DirectoryContact[]; page: number; pageSize: number; total: number; viewCounts?: Partial<Record<DirectoryView,number>> };
export type VendorTransaction = {id:string;kind:"ACQUISITION"|"CONSIGNMENT"|"TECHNICAL_ISSUE"|"SERVICE";refNo:string;createdAt:string;status:string;total:number|null;currency:string;settled:boolean;cancelled:boolean;paidAmount?:number|null;remainingAmount?:number|null;paymentCount?:number;lastPaymentAt?:string|null;direction?:"IN"|"OUT";href:string;title:string};
export type VendorTransactionPage = {allowedSources?:VendorTransaction["kind"][];directionSummaries?:VendorDirectionSummary[];transactionCounts?:VendorTransactionCounts;items:VendorTransaction[];total:number;page:number;pageSize:number;totalsByCurrency:{currency:string;value:number|null}[]};
const optionalText = (max: number) => z.string().trim().max(max);
export const contactInput = z.object({
  kind: z.enum(["customers", "vendors"]),
  id: z.string().min(1).max(100).optional(),
  updatedAt: z.string().datetime().optional(),
  name: z.string().trim().min(1, "Nhập tên liên hệ.").max(200),
  phone: optionalText(32),
  email: optionalText(254).refine(v => !v || z.email().safeParse(v).success, "Email không hợp lệ."),
  address: optionalText(1000),
  bankName: optionalText(200).optional(),
  bankAcc: optionalText(100).optional(),
  businessRoles: z.array(z.enum(VENDOR_BUSINESS_ROLES)).min(1, "Chọn ít nhất một vai trò.").max(3).refine(roles => new Set(roles).size === roles.length, "Vai trò bị trùng.").optional(),
}).strict().superRefine((value, context) => {
  if (value.kind === "customers" && (value.bankName !== undefined || value.bankAcc !== undefined)) context.addIssue({ code: "custom", path: ["bankAcc"], message: "Tài khoản ngân hàng chỉ áp dụng cho nhà cung cấp." });
  if (value.kind === "customers" && value.businessRoles !== undefined) context.addIssue({ code: "custom", path: ["businessRoles"], message: "Vai trò chỉ áp dụng cho nhà cung cấp." });
  if (value.kind === "customers" && !value.phone) context.addIssue({ code: "custom", path: ["phone"], message: "Nhập số điện thoại khách hàng." });
  if (value.id && !value.updatedAt) context.addIssue({ code: "custom", path: ["updatedAt"], message: "Tải lại thông tin trước khi sửa." });
});

