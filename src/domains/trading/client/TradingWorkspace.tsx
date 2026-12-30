"use client";

import { type ReactNode } from "react";
import { useSearchParams } from "next/navigation";
import { AdminRouteWorkspace } from "@/domains/shared/ui/admin-design-contract/AdminRouteWorkspace";
import { AdminWorkspaceNavigation } from "@/domains/shared/ui/admin-design-contract/AdminWorkspaceNavigation";
import type { TradingEntry } from "../shared/trading-navigation";
import {useOperationsNavigation,useUnpaidCaseCount} from "@/domains/shared/ui/navigation/OperationsNavigationProvider";
import {isUnpaidArea,operationAreaForPath,TRADING_OPERATION_STATUSES,UNPAID_AREAS,unpaidAreaHref} from "@/domains/shared/ui/navigation/operations-navigation";


export default function TradingWorkspace({ entries, selected, children, counts, navigationPending = false }: { counts?: Readonly<Record<string, unknown>>; entries: TradingEntry[]; selected: "/admin/acquisitions" | "/admin/orders" | "/admin/consignments"; children: ReactNode; navigationPending?: boolean }) {
  const params = useSearchParams();
  const navigation=useOperationsNavigation();
  const area=operationAreaForPath(selected);
  const unpaid=useUnpaidCaseCount(area, !navigationPending);
  const consignments = selected === "/admin/consignments";
  const orders = selected === "/admin/orders";
  const key = orders ? "view" : "status";
  const current = params.get(key) || (orders ? "all" : "");
  const statuses = consignments ? TRADING_OPERATION_STATUSES.consignment : orders ? TRADING_OPERATION_STATUSES.order : TRADING_OPERATION_STATUSES.acquisition;
  const href = (value: string) => {
    const next = new URLSearchParams(params.toString());
    next.delete("page");
    next.delete("focus");
    if(consignments)["id","new","productId"].forEach(key=>next.delete(key));
    if (orders) next.delete("subFilter");
    if (value && value !== "all") next.set(key, value); else next.delete(key);
    const query = next.toString();
    return selected + (query ? `?${query}` : "");
  };
  const statusEntries: {href:string;label:string;count?:number}[] = statuses.map(([value, label]) => ({ href: href(value), label, count: typeof counts?.[value || "all"] === "number" ? counts[value || "all"] as number : undefined }));
  const active = statuses.some(([value]) => value === current) ? href(current) : "";
  if (!active) statusEntries.push({ href: href(current), label: "Bộ lọc hiện tại", count: typeof counts?.[current] === "number" ? counts[current] as number : undefined });
  if(unpaid.allowed&&isUnpaidArea(area))statusEntries.push({href:unpaidAreaHref(area),label:UNPAID_AREAS[area].unpaidLabel,count:unpaid.count});
  return <AdminRouteWorkspace title="Vận hành" description="Quản lý mua bán và vận hành." navigationLabel="Vận hành" storageKey="admin:operations:menu-width:v1" entries={navigation?.entries??entries} selected={selected}
    selectedNavigation={<div className={consignments?"space-y-3":"space-y-6"}>{consignments&&<AdminWorkspaceNavigation compact showGroupLabel label="Loại ký gửi" entries={[["", "Tất cả loại"], ["IN", "Nhận ký gửi"], ["OUT", "Gửi đối tác"]].map(([direction,label])=>{const next=new URLSearchParams(params.toString());["page","id","new","productId"].forEach(key=>next.delete(key));if(direction)next.set("direction",direction);else next.delete("direction");return {href:`/admin/consignments?${next}`,label};})} selected={(()=>{const next=new URLSearchParams(params.toString());["page","id","new","productId"].forEach(key=>next.delete(key));return `/admin/consignments?${next}`;})()}/>}<AdminWorkspaceNavigation compact showGroupLabel={consignments} label={`Trạng thái ${consignments ? "ký gửi" : orders ? "đơn hàng" : "phiếu nhập"}`} entries={statusEntries} selected={active || href(current)} /></div>}>
    {children}
  </AdminRouteWorkspace>;
}
