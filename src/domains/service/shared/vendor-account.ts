import { z } from "zod";

/** Vendor accounts intentionally use a six-character minimum; staff policy is unchanged. */
export const vendorPasswordInput = z.string().min(6).max(72).refine(value => new TextEncoder().encode(value).length <= 72, "Mật khẩu tối đa 72 byte.");
export type VendorProfile = {
  portalHome?: "/vendor/technical" | "/vendor/reconciliation";
  username: string | null; name: string; email: string; phone: string;
  bankName: string; bankAcc: string; avatarUrl: string | null;
  userVersion: string; vendorVersion: string; banks: string[];
};
