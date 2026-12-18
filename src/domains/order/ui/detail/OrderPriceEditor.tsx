"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminFormDialog } from "@/domains/shared/ui/admin-design-contract/AdminContentDialog";
import { canChangeOrderPrices } from "../../shared/order-price-change";

type Snapshot = {
  updatedAt: string;
  status: string;
  items: { id: string; title: string; quantity: number; price: number }[];
};
export function OrderPriceEditor({
  orderId,
  status,
}: {
  orderId: string;
  status: string;
}) {
  const [open, setOpen] = useState(false);
  if (!canChangeOrderPrices(status)) return null;
  return (
    <>
      <AdminButton
        type="button"
        variant="quiet"
        density="compact"
        onClick={() => setOpen(true)}
      >
        Sửa giá bán
      </AdminButton>
      {open && (
        <Editor
          key={orderId}
          orderId={orderId}
          onClose={() => setOpen(false)}
        />
      )}
    </>
  );
}
function Editor({
  orderId,
  onClose,
}: {
  orderId: string;
  onClose: () => void;
}) {
  const [data, setData] = useState<Snapshot | null>(null),
    [prices, setPrices] = useState<Record<string, string>>({}),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false);
  const router = useRouter();
  useEffect(() => {
    const abort = new AbortController();
    void fetch(`/api/admin/orders/${orderId}/prices`, {
      cache: "no-store",
      signal: abort.signal,
    })
      .then(async (response) => {
        const json = await response.json();
        if (!response.ok)
          throw new Error(json.error || "Không tải được giá bán.");
        setData(json);
        setPrices(
          Object.fromEntries(
            json.items.map((item: Snapshot["items"][number]) => [
              item.id,
              String(item.price),
            ]),
          ),
        );
      })
      .catch((error) => {
        if (!abort.signal.aborted) setError(error.message);
      });
    return () => abort.abort();
  }, [orderId]);
  async function save() {
    if (!data || busy) return;
    const items = data.items
      .filter((item) => Number(prices[item.id]) !== item.price)
      .map((item) => ({ id: item.id, price: Number(prices[item.id]) }));
    if (!items.length) {
      onClose();
      return;
    }
    if (
      items.some((item) => !Number.isSafeInteger(item.price) || item.price <= 0)
    ) {
      setError("Giá bán phải là số nguyên lớn hơn 0.");
      return;
    }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/admin/orders/${orderId}/prices`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ updatedAt: data.updatedAt, items }),
      });
      const json = await response.json();
      if (!response.ok) throw new Error(json.error || "Không lưu được giá.");
      router.refresh();
      onClose();
    } catch (error) {
      setError(error instanceof Error ? error.message : "Không lưu được giá.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <AdminFormDialog
      title="Sửa giá bán trong đơn"
      busy={busy}
      onClose={onClose}
      description="Giá mới cập nhật số còn thu của đơn. Tiền đã thu giữ nguyên."
      footer={
        <AdminButton
          variant="primary"
          type="button"
          disabled={busy || !data || !data.items.length}
          onClick={() => void save()}
        >
          {busy ? "Đang lưu…" : "Lưu giá bán"}
        </AdminButton>
      }
    >
      {error && (
        <p role="alert" className="text-sm text-rose-700">
          {error}
        </p>
      )}
      {!data && !error && <p role="status">Đang tải giá bán…</p>}
      {data && !data.items.length && (
        <p className="text-sm">
          Không có dòng sản phẩm để sửa giá. Giá dịch vụ được xử lý tại nghiệp
          vụ dịch vụ.
        </p>
      )}
      {data?.items.map((item) => (
        <label key={item.id} className="mb-3 block text-sm">
          <span className="mb-1 block">
            {item.title} × {item.quantity}
          </span>
          <input
            className="w-full rounded-lg border border-slate-200 p-2"
            aria-label={`Giá bán ${item.title}`}
            inputMode="numeric"
            value={prices[item.id] || ""}
            disabled={busy}
            onChange={(event) =>
              setPrices((current) => ({
                ...current,
                [item.id]: event.target.value,
              }))
            }
          />
        </label>
      ))}
    </AdminFormDialog>
  );
}
