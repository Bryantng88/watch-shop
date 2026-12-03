import type { OrderTechnicalIssue } from "./service-follow-up";
export type CustomerOrder = {
  id: string; refNo: string | null; createdAt: string; status: string;
  total: number; itemCount: number;
  technicalIssues?: {total:number;items:OrderTechnicalIssue[]};
  items: Array<{ id: string; title: string; sku: string | null; quantity: number; unitPrice: number; subtotal: number }>;
};
export type CustomerOrderPage = {
  items: CustomerOrder[]; total: number; totalValue: number; completed: number; cancelled: number;
  page: number; pageSize: number;
};
