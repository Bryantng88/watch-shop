"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import type { ServiceFollowUpContext } from "../../shared/service-follow-up";
import { technicalIssueLabel } from "../../shared/service-follow-up";

export function ServiceFollowUpPanel({
  issueId,
  onChanged,
}: {
  issueId: string;
  onChanged?: () => void;
}) {
  const [data, setData] = useState<ServiceFollowUpContext | null>(null),
    [query, setQuery] = useState(""),
    [search, setSearch] = useState(""),
    [reload, setReload] = useState(0);
  const [error, setError] = useState(""),
    [message, setMessage] = useState(""),
    [loading, setLoading] = useState(true),
    [pending, setPending] = useState(false),
    [hidden, setHidden] = useState(false);
  const [target, setTarget] = useState(""),
    [price, setPrice] = useState(""),
    [confirmed, setConfirmed] = useState(false);
  const url = `/api/admin/technical-issues/${encodeURIComponent(issueId)}/order-follow-up`;
  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    setError("");
    setData(null);
    setHidden(false);
    setTarget("");
    setConfirmed(false);
    void fetch(`${url}?q=${encodeURIComponent(query)}`, {
      cache: "no-store",
      signal: c.signal,
    })
      .then(async (r) => {
        if (r.status === 403) {
          setHidden(true);
          return;
        }
        const v = await r.json().catch(() => {
          throw Error("Máy chủ chưa trả về dữ liệu hợp lệ. Vui lòng thử lại.");
        });
        if (!r.ok) throw Error(v.error || "Không tải được liên kết đơn hàng.");
        if (!c.signal.aborted) setData(v);
      })
      .catch((e) => {
        if (!c.signal.aborted)
          setError(
            e instanceof Error
              ? e.message
              : "Không tải được liên kết đơn hàng.",
          );
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [url, query, reload]);
  async function submit(action: "LINK" | "CHARGE") {
    if (!data || pending) return;
    setPending(true);
    setError("");
    setMessage("");
    try {
      const r = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action,
          version: data.version,
          ...(action === "LINK"
            ? { orderItemId: target }
            : { price: Number(price), confirmed }),
        }),
      });
      const v = await r.json().catch(() => {
        throw Error("Máy chủ chưa trả về dữ liệu hợp lệ. Vui lòng thử lại.");
      });
      if (!r.ok) throw Error(v.error || "Không lưu được phần phát sinh.");
      setMessage(
        action === "LINK"
          ? "Đã liên kết hồ sơ service và các TI về đơn gốc. Tiến độ và tiền đơn giữ nguyên."
          : "Đã ghi nhận giá thu khách. Trạng thái TI và chi phí kỹ thuật giữ nguyên.",
      );
      setReload((n) => n + 1);
      onChanged?.();
    } catch (e) {
      setError(
        e instanceof Error ? e.message : "Không lưu được phần phát sinh.",
      );
    } finally {
      setPending(false);
    }
  }
  if (hidden) return null;
  return (
    <section
      aria-label="Liên kết đơn hàng và phát sinh"
      className="min-w-0 space-y-3 border-b border-slate-100 py-4 text-sm"
    >
      <h3 className="text-sm font-bold text-slate-950">Đơn hàng & phát sinh</h3>
      {loading && (
        <p role="status" className="text-xs text-slate-500">
          Đang tải liên kết…
        </p>
      )}
      {error && (
        <p role="alert" className="text-sm text-rose-700">
          {error}{" "}
          <AdminButton
            variant="quiet"
            density="compact"
            disabled={pending}
            onClick={() => setReload((n) => n + 1)}
          >
            Tải lại
          </AdminButton>
        </p>
      )}
      {message && (
        <p role="status" className="text-xs text-emerald-700">
          {message}
        </p>
      )}
      {data && (
        <>
          <p className="text-xs text-slate-500">
            TI: {technicalIssueLabel(data.issue.status)} ·{" "}
            {data.issue.serviceRefNo || "Hồ sơ service"}
          </p>
          {data.order ? (
            <div>
              <Link
                className="font-semibold text-blue-700 hover:underline"
                href={`/admin/orders/${encodeURIComponent(data.order.id)}`}
              >
                {data.order.refNo || "Đơn gốc"}
              </Link>
              <p className="mt-1 text-xs text-slate-500">
                {data.order.customerName} · {data.order.itemTitle}
              </p>
            </div>
          ) : (
            <>
              <p className="text-xs text-slate-500">
                Chưa có đơn gốc. Liên kết áp dụng cho toàn bộ TI trong cùng hồ
                sơ service, kể cả TI đã hoàn tất; không cộng tiền tự động.
              </p>
              {data.canLink && (
                <form
                  className="space-y-3"
                  data-admin-form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setQuery(search.trim());
                  }}
                >
                  <div className="flex gap-2">
                    <input
                      aria-label="Tìm mã đơn gốc"
                      className="h-9 min-w-0 flex-1 rounded-lg border border-slate-200 px-3 text-sm"
                      value={search}
                      maxLength={100}
                      placeholder="Nhập mã đơn gốc…"
                      disabled={pending}
                      onChange={(e) => setSearch(e.target.value)}
                    />
                    <AdminButton
                      type="submit"
                      density="compact"
                      disabled={pending}
                    >
                      Tìm
                    </AdminButton>
                  </div>
                  <label className="block text-xs text-slate-600">
                    Dòng đồng hồ trong đơn
                    <select
                      aria-label="Dòng đồng hồ trong đơn"
                      className="mt-1 h-10 w-full rounded-lg border border-slate-200 bg-white px-2 text-sm"
                      value={target}
                      disabled={pending}
                      onChange={(e) => setTarget(e.target.value)}
                    >
                      <option value="">Chọn đúng đơn và đồng hồ</option>
                      {data.candidates.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.refNo || c.orderId} · {c.customerName} ·{" "}
                          {c.watchNote || c.title} · {c.title}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!data.candidates.length && (
                    <p className="text-xs text-slate-500">
                      Chưa có dòng phù hợp. Với hồ sơ chưa có khách hàng, cần
                      nhập chính xác mã đơn.
                    </p>
                  )}
                  <AdminButton
                    density="compact"
                    disabled={!target || pending}
                    onClick={() => void submit("LINK")}
                  >
                    {pending ? "Đang liên kết…" : "Liên kết về đơn gốc"}
                  </AdminButton>
                </form>
              )}
            </>
          )}
          {data.charge ? (
            <p className="text-sm">
              Đã ghi nhận{" "}
              <strong className="tabular-nums">
                {data.charge.price.toLocaleString("vi-VN")} ₫
              </strong>{" "}
              ·{" "}
              <Link
                className="text-blue-700 hover:underline"
                href={`/admin/orders/${encodeURIComponent(data.charge.orderId)}`}
              >
                {data.charge.refNo || "Xem đơn thu dịch vụ"}
              </Link>
            </p>
          ) : data.issue.billing === "INCLUDED" ? (
            <p className="text-xs text-slate-500">
              TI ban đầu thuộc dịch vụ đã có trong đơn. Không tạo khoản thu
              trùng.
            </p>
          ) : (
            data.order && (
              <>
                <p className="text-xs text-slate-500">
                  Phát sinh chưa xác nhận thu. Hoàn tất TI không tự cộng tiền
                  vào đơn.
                </p>
                {data.reason && (
                  <p className="text-xs text-amber-800">{data.reason}</p>
                )}
                {data.canCharge &&
                  data.mode !== "BLOCKED" &&
                  data.issue.status !== "CANCELED" && (
                    <div className="space-y-3" data-admin-form>
                      <label className="block text-xs text-slate-600">
                        Giá thu khách (VND)
                        <input
                          type="number"
                          inputMode="numeric"
                          min={1}
                          max={9999999999}
                          step={1}
                          value={price}
                          disabled={pending}
                          onChange={(e) => {
                            setPrice(e.target.value);
                            setConfirmed(false);
                          }}
                          className="mt-1 block h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                        />
                      </label>
                      <label className="flex items-start gap-2 text-xs text-slate-600">
                        <input
                          type="checkbox"
                          checked={confirmed}
                          disabled={pending}
                          onChange={(e) => setConfirmed(e.target.checked)}
                          className="mt-0.5"
                        />
                        Khách đã đồng ý dịch vụ và giá thu này. Giá thu độc lập
                        với chi phí kỹ thuật.
                      </label>
                      <AdminButton
                        variant="primary"
                        density="compact"
                        disabled={
                          pending ||
                          !confirmed ||
                          !Number.isSafeInteger(Number(price)) ||
                          Number(price) < 1 ||
                          Number(price) > 9999999999
                        }
                        onClick={() => void submit("CHARGE")}
                      >
                        {pending
                          ? "Đang ghi nhận…"
                          : data.mode === "SUPPLEMENT"
                            ? "Tạo đơn bổ sung"
                            : "Thêm phát sinh vào đơn"}
                      </AdminButton>
                    </div>
                  )}
              </>
            )
          )}
        </>
      )}
    </section>
  );
}
