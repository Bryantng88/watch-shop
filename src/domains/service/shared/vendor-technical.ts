import { z } from "zod";
import { PERMISSIONS } from "@/constants/permissions";

export const VENDOR_TECHNICAL_PERMISSION = PERMISSIONS.VENDOR_TECHNICAL_ACCESS;
export const VENDOR_TECHNICAL_HOME = "/vendor/technical";
export const VENDOR_TECHNICAL_VIEWS = ["ACTIVE", "WAITING_REVIEW", "DONE", "ALL"] as const;
export type VendorTechnicalView = typeof VENDOR_TECHNICAL_VIEWS[number];
export const vendorWorkItemInput = z.object({
  technicalDetailCatalogId:z.string().min(1).max(100),
  cost:z.number().int().min(0).max(999999999999).nullable(),
  completed:z.boolean(),
  replacementPartCodes:z.array(z.enum(["MOVEMENT_COMPLETE","MAINSPRING","GEAR","BALANCE_WHEEL","BALANCE_STAFF","HAIRSPRING"])).max(6).default([]),
}).strict();
export type VendorWorkItemInput=z.infer<typeof vendorWorkItemInput>;
export type VendorWorkItem=VendorWorkItemInput & {name:string;area:string;isPrimary:boolean;source:"SHOP"|"VENDOR"};
export type VendorShopProposal={summary:string;area:string;technicalDetailCatalogId:string|null;name:string|null};
export function vendorShopProposal(value:unknown):VendorShopProposal|null {
 if(!value || typeof value!=="object" || Array.isArray(value))return null;
 const item=value as Record<string,unknown>;
 return {summary:typeof item.summary==="string"?item.summary:"",area:typeof item.area==="string"?item.area:"GENERAL",technicalDetailCatalogId:typeof item.technicalDetailCatalogId==="string"?item.technicalDetailCatalogId:null,name:typeof item.name==="string"?item.name:null};
}
export const vendorReportCommand = z.object({
  action: z.enum(["save", "submit", "start"]),
  items:z.array(vendorWorkItemInput).min(1).max(20).refine(items=>new Set(items.map(item=>item.technicalDetailCatalogId)).size===items.length,"Không chọn trùng hạng mục.").optional(),
  issueVersion: z.string().datetime(),
  reportVersion: z.number().int().min(0),
  progressNote: z.string().max(4000).default(""),
  resolutionNote: z.string().max(4000).default(""),
  proposedCost: z.number().finite().int().min(0).max(999999999999).nullable(),
  technicalDetailCatalogId: z.string().min(1).max(100).optional(),
  expectedWorkingDays: z.number().int().min(1).max(365).optional(),
  replacementPartCodes: z.array(z.enum(["MOVEMENT_COMPLETE", "MAINSPRING", "GEAR", "BALANCE_WHEEL", "BALANCE_STAFF", "HAIRSPRING"])).max(6).optional(),
}).strict();
export type VendorReportCommand = z.infer<typeof vendorReportCommand>;
export type VendorTechnicalItem = {
  id: string; title: string; watchTitle: string; sku: string | null; reference: string;
  stage: "READY" | "PROCESSING" | "WAITING_REVIEW" | "RETURNED" | "DONE" | "CANCELED" | "WAITING_SHOP";
  area?: string; technicalDetailCatalogId?: string | null; imageUrl?: string;
  detail: string | null; dueAt: string | null; issueVersion: string;
  finalCost: number | null;
  report: { items?:VendorWorkItem[]; shopProposal?:VendorShopProposal|null; replacementPartCodes?: string[]; version: number; instructions: string; progressNote: string; resolutionNote: string; proposedCost: number | null; status: string; reviewNote: string | null; submittedAt: string | null };
};
export type VendorTechnicalPage = { items: VendorTechnicalItem[]; total: number; page: number; pageSize: number; q: string; view: VendorTechnicalView; details?: Array<{id:string;area:string;code:string;name:string}>; vendorName: string; counts: { active: number; waiting: number; done: number } };

/** Extra staff roles cannot broaden an external account's HTTP surface. */
export function externalVendorRoute(pathname: string, method: string) {
  if ((pathname === "/admin" || pathname === "/admin/dashboard") && ["GET", "HEAD"].includes(method)) return "HOME";
  if (["GET", "HEAD"].includes(method) && (pathname === VENDOR_TECHNICAL_HOME || pathname === "/api/vendor/technical")) return "PORTAL";
  if (["GET", "HEAD"].includes(method) && /^\/api\/vendor\/technical\/[A-Za-z0-9_-]{1,100}\/image$/.test(pathname)) return "PORTAL";
  if (method === "POST" && /^\/api\/vendor\/technical\/[A-Za-z0-9_-]{1,100}$/.test(pathname)) return "PORTAL";
  if (["GET", "HEAD"].includes(method) && /^\/api\/vendor\/reconciliation\/(ACQUISITION|CONSIGNMENT|ORDER|TECHNICAL_ISSUE|SERVICE)\/[A-Za-z0-9_-]{1,100}\/items\/[A-Za-z0-9_-]{1,100}\/image$/.test(pathname)) return "PORTAL";
  if (["GET", "HEAD"].includes(method) && ["/vendor/reconciliation", "/api/vendor/reconciliation"].includes(pathname)) return "PORTAL";
  if (["GET", "HEAD"].includes(method) && pathname === "/vendor/profile") return "PORTAL";
  if (["GET", "HEAD", "PATCH"].includes(method) && pathname === "/api/vendor/profile") return "PORTAL";
  if (method === "POST" && pathname === "/api/vendor/profile/password") return "PORTAL";
  return "DENY";
}

export const TECHNICAL_PART_LABELS:Record<string,string> = {MOVEMENT_COMPLETE:"Bộ máy",MAINSPRING:"Dây cót",GEAR:"Bánh răng",BALANCE_WHEEL:"Bánh lắc",BALANCE_STAFF:"Trục lắc",HAIRSPRING:"Dây tóc"};
