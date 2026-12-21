import { z } from "zod";

export const customerSellerInput = z.object({
  name: z.string().trim().min(1, "Nhập tên người bán.").max(160),
  phone: z.string().trim().min(1, "Nhập số điện thoại người bán.").max(32),
  address: z.string().trim().max(500).optional(),
});
export type NewCustomerSeller = z.infer<typeof customerSellerInput>;
export type CustomerSeller = {
  id: string;
  name: string;
  phone: string | null;
  address: string | null;
};
export type SellerSnapshot = {
  name: string;
  phone: string | null;
  address: string | null;
};
export function readSellerSnapshot(value: unknown): SellerSnapshot | null {
  const parsed = z
    .object({
      name: z.string(),
      phone: z.string().nullable(),
      address: z.string().nullable(),
    })
    .safeParse(value);
  return parsed.success ? parsed.data : null;
}
export function sellerPhone(value: string) {
  const digits = value.replace(/\D/g, "");
  const phone =
    digits.startsWith("84") && digits.length === 11
      ? `0${digits.slice(2)}`
      : digits;
  if (!/^\d{8,15}$/.test(phone))
    throw new Error("Số điện thoại người bán không hợp lệ.");
  return phone;
}

export type CustomerAcquisitionPage = {
  items: {
    id: string;
    refNo: string | null;
    type: string;
    status: string;
    acquiredAt: string;
    currency: string;
    totalAmount: number | null;
    titles: string[];
  }[];
  total: number;
  page: number;
  totalPages: number;
};
