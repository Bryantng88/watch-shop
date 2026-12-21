"use client";
import { useEffect, useId, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";

import type {
  CustomerSeller,
  NewCustomerSeller,
} from "../../shared/customer-seller";
const FIELD_CLASS =
  "h-10 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-900 outline-none transition focus:border-violet-300 focus:ring-2 focus:ring-violet-100 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-400";
export type CustomerSellerValue = {
  customer: CustomerSeller | null;
  newCustomer: NewCustomerSeller | null;
};
export function CustomerSellerField({
  value,
  onChange,
  disabled,
  canCreate,
}: {
  value: CustomerSellerValue;
  onChange: (value: CustomerSellerValue) => void;
  disabled?: boolean;
  canCreate: boolean;
}) {
  const id = useId();
  const [q, setQuery] = useState("");
  const [items, setItems] = useState<CustomerSeller[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [reload, setReload] = useState(0);
  const searching =
    !value.customer && !value.newCustomer && q.trim().length >= 2;
  useEffect(() => {
    if (!searching) {
      setItems([]);
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setItems([]);
    setLoading(true);
    setError("");
    const timer = setTimeout(() => {
      void fetch(
        `/api/admin/acquisitions/customers?q=${encodeURIComponent(q.trim())}`,
        { signal: controller.signal, cache: "no-store" },
      )
        .then(async (res) => {
          const json = await res.json();
          if (!res.ok) throw Error(json.error || "Không tìm được khách hàng.");
          if (!controller.signal.aborted) setItems(json.items);
        })
        .catch((e) => {
          if (!controller.signal.aborted)
            setError(
              e instanceof Error ? e.message : "Không tìm được khách hàng.",
            );
        })
        .finally(() => {
          if (!controller.signal.aborted) setLoading(false);
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, searching, reload]);
  function clear() {
    onChange({ customer: null, newCustomer: null });
    setQuery("");
  }
  return (
    <div className="relative min-w-0">
      <div className="mb-2 flex items-center justify-between gap-2">
        <label
          className="mb-2 block text-sm font-semibold text-slate-900"
          htmlFor={`${id}-search`}
        >
          Người bán <span className="text-rose-500">*</span>
        </label>
        {canCreate && !value.newCustomer && !value.customer && (
          <AdminButton
            type="button"
            variant="quiet"
            density="compact"
            disabled={disabled}
            onClick={() =>
              onChange({
                customer: null,
                newCustomer: {
                  name: "",
                  phone: /^[+\d\s.-]+$/.test(q) ? q : "",
                  address: "",
                },
              })
            }
          >
            Thêm khách
          </AdminButton>
        )}
        {(value.customer || value.newCustomer) && (
          <AdminButton
            type="button"
            variant="quiet"
            density="compact"
            disabled={disabled}
            onClick={clear}
          >
            Chọn lại
          </AdminButton>
        )}
      </div>
      {value.customer ? (
        <>
          <p className="min-h-10 py-2 text-sm font-semibold text-slate-900">
            {value.customer.name}
          </p>
          <p className="text-xs text-slate-500">
            {value.customer.phone || "Chưa có SĐT"}
            {value.customer.address ? ` · ${value.customer.address}` : ""}
          </p>
        </>
      ) : value.newCustomer ? (
        <p className="flex min-h-10 items-center text-sm text-slate-500">
          Khách hàng mới
        </p>
      ) : (
        <>
          <input
            className={FIELD_CLASS}
            id={`${id}-search`}
            aria-label="Tìm người bán"
            value={q}
            disabled={disabled}
            maxLength={100}
            placeholder="Tên hoặc số điện thoại"
            autoComplete="off"
            onChange={(e) => setQuery(e.target.value)}
          />
          {searching && (
            <div data-admin-keep-border className="absolute z-30 mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-slate-200 bg-white p-1 shadow-lg">
              {loading ? (
                <p role="status" className="p-3 text-sm text-slate-500">
                  Đang tìm…
                </p>
              ) : error ? (
                <div role="alert" className="p-3 text-sm text-slate-500">
                  {error}
                  <AdminButton
                    variant="quiet"
                    density="compact"
                    onClick={() => setReload((n) => n + 1)}
                  >
                    Thử lại
                  </AdminButton>
                </div>
              ) : items.length ? (
                items.map((customer) => (
                  <AdminButton
                    key={customer.id}
                    type="button"
                    variant="contextual"
                    disabled={disabled}
                    className="block w-full px-3 py-2 text-left"
                    onClick={() => {
                      onChange({ customer, newCustomer: null });
                      setQuery("");
                    }}
                  >
                    <span className="block truncate text-sm font-semibold">
                      {customer.name}
                    </span>
                    <span className="block text-xs text-slate-500">
                      {customer.phone || "Chưa có SĐT"}
                    </span>
                  </AdminButton>
                ))
              ) : (
                <p className="p-3 text-sm text-slate-500">
                  Không tìm thấy khách hàng.
                  {canCreate ? " Chọn Thêm khách để nhập người bán mới." : ""}
                </p>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}

export function CustomerSellerDetails({
  value,
  onChange,
  disabled,
}: {
  value: CustomerSellerValue;
  onChange: (value: CustomerSellerValue) => void;
  disabled?: boolean;
}) {
  const id = useId();
  if (!value.newCustomer) return null;
  return (
    <div data-admin-content-divider className="grid gap-4 border-t border-slate-100 py-4 md:grid-cols-3">
      <div>
        <label
          className="mb-2 block text-sm font-semibold text-slate-900"
          htmlFor={`${id}-name`}
        >
          Tên người bán
        </label>
        <input
          className={FIELD_CLASS}
          id={`${id}-name`}
          value={value.newCustomer.name}
          maxLength={160}
          disabled={disabled}
          autoComplete="off"
          onChange={(e) =>
            onChange({
              ...value,
              newCustomer: { ...value.newCustomer!, name: e.target.value },
            })
          }
        />
      </div>
      <div>
        <label
          className="mb-2 block text-sm font-semibold text-slate-900"
          htmlFor={`${id}-phone`}
        >
          Số điện thoại
        </label>
        <input
          className={FIELD_CLASS}
          id={`${id}-phone`}
          type="tel"
          value={value.newCustomer.phone}
          maxLength={32}
          disabled={disabled}
          autoComplete="off"
          onChange={(e) =>
            onChange({
              ...value,
              newCustomer: { ...value.newCustomer!, phone: e.target.value },
            })
          }
        />
      </div>
      <div>
        <label
          className="mb-2 block text-sm font-semibold text-slate-900"
          htmlFor={`${id}-address`}
        >
          Địa chỉ <span className="font-normal text-slate-500">(tùy chọn)</span>
        </label>
        <input
          className={FIELD_CLASS}
          id={`${id}-address`}
          value={value.newCustomer.address || ""}
          maxLength={500}
          disabled={disabled}
          autoComplete="off"
          onChange={(e) =>
            onChange({
              ...value,
              newCustomer: { ...value.newCustomer!, address: e.target.value },
            })
          }
        />
      </div>
      <p className="text-xs text-slate-500 md:col-span-3">
        Hồ sơ khách được tạo khi lưu phiếu.
      </p>
    </div>
  );
}
