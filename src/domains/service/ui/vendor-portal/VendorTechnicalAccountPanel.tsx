"use client";
import { useEffect, useState } from "react";
import { AdminButton } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { AdminManagementSection } from "@/domains/shared/ui/admin-design-contract/AdminManagement";
import { ADMIN_UI } from "@/domains/shared/ui/admin-design-contract";
type Account = {
  userId: string;
  vendorId: string;
  isActive: boolean;
  reconciliationEnabled: boolean;
  vendor: {
    reconciliationCustomerId: string | null;
    reconciliationCustomer: {
      id: string;
      name: string;
      phone: string | null;
    } | null;
  };
  user: {
    username: string | null;
    email: string | null;
    name: string | null;
    roles: { permissions: { code: string }[] }[];
  };
};
const financial = (a: Account | null) => a?.reconciliationEnabled === true;
export default function VendorTechnicalAccountPanel({
  vendorId,
  vendorName,
  eligible,
  technicalEligible = true,
  embedded = false,
  onBusyChange,
}: {
  vendorId: string;
  vendorName?: string;
  eligible: boolean;
  technicalEligible?: boolean;
  embedded?: boolean;
  onBusyChange?: (busy: boolean) => void;
}) {
  const [account, setAccount] = useState<Account | null>(null),
    [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [message, setMessage] = useState("");
  const [username, setUsername] = useState(""),
    [password, setPassword] = useState(""),
    [reconciliation, setReconciliation] = useState(false),
    [customerId, setCustomerId] = useState<string | null>(null),
    [canManage, setCanManage] = useState(false);
  const [search, setSearch] = useState(""),
    [customers, setCustomers] = useState<
      { id: string; name: string; phone: string | null }[]
    >([]),
    [searching, setSearching] = useState(false);
  const endpoint = `/api/admin/vendors/${encodeURIComponent(vendorId)}/technical-access`;
  function apply(a: Account | null) {
    setAccount(a);
    setUsername(a?.user.username || "");
    setReconciliation(financial(a));
    setCustomerId(a?.vendor.reconciliationCustomerId ?? null);
    setCustomers(
      a?.vendor.reconciliationCustomer ? [a.vendor.reconciliationCustomer] : [],
    );
  }
  useEffect(() => {
    const c = new AbortController();
    setLoading(true);
    void fetch(endpoint, { cache: "no-store", signal: c.signal })
      .then(async (response) => {
        const result = await response.json();
        if (!response.ok) throw new Error(result.message);
        apply(result.account);
        setCanManage(result.canManageReconciliation === true);
      })
      .catch((cause) => {
        if (!c.signal.aborted)
          setError(
            cause instanceof Error ? cause.message : "Chưa tải được tài khoản.",
          );
      })
      .finally(() => {
        if (!c.signal.aborted) setLoading(false);
      });
    return () => c.abort();
  }, [endpoint]);
  async function findCustomers() {
    if (searching) return;
    setSearching(true);
    setError("");
    try {
      const response = await fetch(
        `/api/admin/contacts?kind=customers&q=${encodeURIComponent(search.trim())}`,
        { cache: "no-store" },
      );
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.error || "Không thể tìm khách hàng.");
      setCustomers(data.items);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Không thể tìm khách hàng.");
    } finally {
      setSearching(false);
    }
  }
  async function save(active?: boolean) {
    if (busy) return;
    setBusy(true);
    onBusyChange?.(true);
    setError("");
    setMessage("");
    try {
      const scopes = canManage
        ? {
            ...(!account || reconciliation !== financial(account)
              ? { reconciliation }
              : {}),
            ...(!account ||
            customerId !== (account.vendor.reconciliationCustomerId ?? null)
              ? { customerId }
              : {}),
          }
        : {};
      const response = await fetch(endpoint, {
        method: account ? "PATCH" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(
          account
            ? {
                isActive: active ?? account.isActive,
                ...(username ? { username } : {}),
                ...(password ? { password } : {}),
                ...scopes,
              }
            : { username, password, ...scopes },
        ),
      });
      const data = await response.json();
      if (!response.ok)
        throw new Error(data.message || "Chưa lưu được tài khoản.");
      apply(data.account);
      setPassword("");
      setMessage("Đã lưu tài khoản đối tác.");
    } catch (e) {
      setError(
        e instanceof Error
          ? e.message
          : "Chưa xác nhận được kết quả. Tải lại trước khi thử lại.",
      );
    } finally {
      setBusy(false);
      onBusyChange?.(false);
    }
  }
  const input = ADMIN_UI.input + " mt-1.5 min-h-11 w-full px-3 text-sm";
  const content = (
    <>
      <p className={ADMIN_UI.sectionDescription}>
        Tài khoản riêng của vendor. Kỹ thuật và đối chiếu công nợ là hai quyền
        tách biệt; công nợ chỉ đọc.
      </p>
      {error && (
        <p role="alert" className="mt-3 text-sm text-rose-700">
          {error}
        </p>
      )}
      {loading ? (
        <p role="status" className="mt-3 text-sm text-slate-500">
          Đang tải tài khoản…
        </p>
      ) : !account && (!eligible || (!technicalEligible && !canManage)) ? (
        <p className="mt-4 text-sm text-slate-600">
          {!eligible ? "NCC cần đang hoạt động để được cấp tài khoản." : "Cần quyền đối chiếu công nợ để cấp tài khoản cho vendor mua bán."}
        </p>
      ) : (
        <form
          className="mt-4 max-w-2xl space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void save();
          }}
        >
          {account && (
            <p className="text-sm text-slate-700">
              {account.isActive ? "Đang hoạt động" : "Đã khóa"}
            </p>
          )}
          <label className="block text-xs text-slate-600">
            Tên đăng nhập
            <input
              required
              disabled={busy || !eligible}
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              minLength={2}
              maxLength={40}
              className={input}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
            />
          </label>
          <label className="block text-xs text-slate-600">
            {account
              ? "Mật khẩu mới (để trống nếu giữ nguyên)"
              : "Mật khẩu đăng nhập"}
            <input
              type="password"
              required={!account}
              disabled={busy || !eligible}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              maxLength={72}
              className={input}
              autoComplete="new-password"
            />
          </label>
          <p className={ADMIN_UI.metadata}>
            {technicalEligible
              ? "Quyền kỹ thuật: chỉ các phiếu đang giao cho vendor này."
              : "Vendor không có vai trò Kỹ thuật; chỉ dùng portal công nợ khi được cấp quyền."}
          </p>
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={reconciliation}
              disabled={busy || !eligible || !canManage}
              onChange={(e) => setReconciliation(e.target.checked)}
            />
            Cho phép đối chiếu công nợ
          </label>
          {canManage && (
            <fieldset disabled={busy || !eligible} className="space-y-2">
              <legend className="text-xs font-medium text-slate-600">
                Hồ sơ Khách hàng tương ứng (để lấy đơn bán cho vendor)
              </legend>
              <div className="flex gap-2">
                <input
                  aria-label="Tìm khách hàng để liên kết"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className={input}
                  placeholder="Tên, điện thoại hoặc email"
                />
                <AdminButton
                  type="button"
                  variant="secondary"
                  disabled={searching}
                  onClick={() => void findCustomers()}
                >
                  {searching ? "Đang tìm…" : "Tìm"}
                </AdminButton>
              </div>
              <select
                aria-label="Khách hàng liên kết"
                value={customerId ?? ""}
                onChange={(e) => setCustomerId(e.target.value || null)}
                className={input}
              >
                <option value="">Chưa liên kết</option>
                {customers.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.phone ? ` · ${c.phone}` : ""}
                  </option>
                ))}
              </select>
              <p className={ADMIN_UI.metadata}>
                Chọn đúng hồ sơ: vendor sẽ xem toàn bộ đơn bán đã ghi nhận của
                khách hàng này. Không tự ghép theo tên hoặc số điện thoại. Mỗi
                hồ sơ chỉ liên kết một vendor.
              </p>
            </fieldset>
          )}
          {!canManage && (
            <p className={ADMIN_UI.metadata}>
              Cần quyền quản lý tài khoản và tài chính/mua bán để thay đổi quyền
              công nợ hoặc liên kết khách hàng.
            </p>
          )}
          <div className="flex flex-wrap gap-2">
            {eligible && (
              <AdminButton type="submit" variant="primary" disabled={busy}>
                {account ? "Lưu tài khoản" : "Tạo tài khoản"}
              </AdminButton>
            )}
            {account && (account.isActive || eligible) && (
              <AdminButton
                type="button"
                variant="secondary"
                disabled={busy}
                onClick={() => void save(!account.isActive)}
              >
                {account.isActive ? "Khóa truy cập" : "Mở truy cập"}
              </AdminButton>
            )}
          </div>
          {message && (
            <p role="status" className="text-sm text-slate-600">
              {message}
            </p>
          )}
        </form>
      )}
    </>
  );
  return embedded ? (
    content
  ) : (
    <AdminManagementSection
      title={
        vendorName ? `Tài khoản đối tác · ${vendorName}` : "Tài khoản đối tác"
      }
    >
      {content}
    </AdminManagementSection>
  );
}
