"use client";
import { OrderPriceEditor } from "./OrderPriceEditor";
import { WatchQuickPreviewTrigger } from "@/domains/shared/ui/work-object/WatchQuickPreviewTrigger";

import { ADMIN_DETAIL as detail } from "@/domains/shared/ui/admin-design-contract/AdminDetail";
import Image from "next/image";
import { ImageIcon, PackageCheck } from "lucide-react";
import {
  buildMediaUrl,
  EmptyState,
  fmtMoney,
  itemLineTotal,
  SectionCard,
  type OrderDetailData,
} from "./shared";

export default function OrderItemsPanel({ data }: { data: OrderDetailData }) {
  const currency = data.currency || "VND";
  const items = data.items ?? [];

  return (
    <SectionCard id="order-items"
      icon={<PackageCheck className="h-5 w-5" />}
      title="Sản phẩm / dịch vụ"
      actions={<OrderPriceEditor orderId={data.id} status={data.status} />}
      subtitle={`${items.length} dòng trong đơn`}
    >
      {items.length ? (
        <div className="min-w-0">
          <div className={detail.itemHead}>
            <div>Sản phẩm</div>
            <div className="text-right">Số lượng</div>
            <div className="text-right">Thành tiền</div>
          </div>

          <div data-admin-rows className="divide-y divide-slate-100">
            {items.map((item) => {
              const imageSrc = buildMediaUrl(item.img);
              const unitPrice = Number(item.unitPriceAgreed ?? item.listPrice ?? 0);
              const lineTotal = itemLineTotal(item);

              return (
                <div
                  key={item.id}
                  className={detail.itemRow}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    {item.productType === "WATCH" && item.productId ? <WatchQuickPreviewTrigger watch={{productId:item.productId,label:item.title,imageUrl:imageSrc}} className="shrink-0 rounded-lg"><div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                      {imageSrc ? (
                        <Image src={imageSrc} alt={item.title} width={48} height={48} unoptimized className="h-full w-full object-cover" />
                      ) : (
                        <ImageIcon className="h-5 w-5 text-slate-400" />
                      )}
                    </div></WatchQuickPreviewTrigger> : <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-slate-200 bg-slate-100">
                      {imageSrc ? (
                        <Image src={imageSrc} alt={item.title} width={48} height={48} unoptimized className="h-full w-full object-cover" />
                      ) : (
                        <ImageIcon className="h-5 w-5 text-slate-400" />
                      )}
                    </div>}

                    <div className="min-w-0">
                      <div className="flex min-w-0 flex-wrap items-center gap-2">
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-600">
                          {item.kind || "PRODUCT"}
                        </span>
                        {item.variantId ? (
                          <span className="truncate text-xs text-slate-400">
                            {item.variantId}
                          </span>
                        ) : null}
                      </div>

                      <div className={detail.itemName}>
                        {item.productType === "WATCH" && item.productId ? <WatchQuickPreviewTrigger watch={{productId:item.productId,label:item.title,imageUrl:imageSrc}} className="max-w-full text-left hover:underline">{item.title}</WatchQuickPreviewTrigger> : item.title}
                      </div>

                      <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
                        <span>Giá chốt: {fmtMoney(unitPrice, currency)}</span>
                        {item.listPrice != null ? <span>Niêm yết: {fmtMoney(item.listPrice, currency)}</span> : null}
                        {item.linkedProductTitle ? <span className="truncate">{item.linkedProductTitle}</span> : null}
                        {item.serviceScope ? <span>{item.serviceScope}</span> : null}
                      </div>

                      {item.customerItemNote ? (
                        <div className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-600">
                          {item.customerItemNote}
                        </div>
                      ) : null}
                    </div>
                  </div>

                  <div className="text-right">
                    <div className="text-sm font-semibold text-slate-950">{item.quantity}</div>
                    <div className="text-[11px] text-slate-400">x {fmtMoney(unitPrice, currency)}</div>
                  </div>

                  <div className="text-right">
                    <div className="text-sm font-semibold text-slate-950">
                      {fmtMoney(lineTotal, currency)}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <EmptyState text="Đơn chưa có sản phẩm." />
      )}
    </SectionCard>
  );
}
