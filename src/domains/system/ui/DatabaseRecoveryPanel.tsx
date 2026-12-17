'use client';
import { useCallback, useEffect, useState } from 'react';
import { AdminButton, AdminDisclosureSummary } from '@/domains/shared/ui/admin-design-contract/AdminButton';
import { AdminWorkspaceHeading } from '@/domains/shared/ui/admin-design-contract/AdminWorkspaceHeading';
import type {
  DatabaseOperation,
  DatabaseProvider,
  DatabaseRecoveryStatus,
} from '../shared/database-recovery';
const names: Record<DatabaseProvider, string> = {
  nas: 'PostgreSQL NAS',
  supabase: 'Supabase',
};
const actions: Record<DatabaseOperation, string> = {
  backup: 'Sao lưu',
  drill: 'Phục hồi thử',
  preflight: 'Kiểm tra chuyển đổi',
  switch: 'Chuyển database',
  'preflight-recovery': 'Kiểm tra phục hồi khẩn cấp',
  recover: 'Phục hồi Supabase',
};
const checkNames: Record<string, string> = {
  independentOperator: 'Kênh phục hồi không phụ thuộc DB',
  profiles: 'Cấu hình hai database',
  nasDurability: 'Ghi bền vững và kiểm tra dữ liệu NAS',
  runtimeRoles: 'Tài khoản ứng dụng và khóa ghi',
  writers: 'Các ứng dụng và tác vụ nền',
  nasIdentity: 'Định danh máy chủ và cụm PostgreSQL NAS',
  backgroundProducers: 'Danh sách worker chờ chuyển nguồn hoàn tất',
  maintenanceIngress: 'Chế độ bảo trì toàn bộ cổng truy cập',
  externalKeyCustody: 'Bản giữ khóa giải mã ngoài NAS',
  restoreDrill: 'Kiểm tra phục hồi backup',
  releaseAcceptance: 'Kiểm thử các nghiệp vụ',
  persistentConfiguration: 'Cấu hình triển khai lâu dài',
  activeExternalJobs: 'Tác vụ AI/worker đang chạy',
  databaseWriters: 'Tác vụ nền bên trong database',
  postgresVersion: 'Phiên bản PostgreSQL',
  recoveryPoint: 'Backup đã phục hồi thử',
  targetRuntimeRole: 'Tài khoản DB dự phòng',
  externalFence: 'Cô lập NAS cũ',
};
function date(raw: string) {
  return new Date(raw).toLocaleString('vi-VN', {
    timeZone: 'Asia/Ho_Chi_Minh',
  });
}
const defaultHeaders: Record<string, string> = {};
export default function DatabaseRecoveryPanel({
  endpoint = '/api/admin/system/database',
  requestHeaders = defaultHeaders,
  operatorUrl,
}: {
  endpoint?: string;
  requestHeaders?: Record<string, string>;
  operatorUrl?: string;
}) {
  const [state, setState] = useState<DatabaseRecoveryStatus | null>(null),
    [error, setError] = useState(''),
    [pending, setPending] = useState(false),
    [confirmation, setConfirmation] = useState(''),
    [lossAccepted, setLossAccepted] = useState(false);
  const load = useCallback(async () => {
    try {
      const r = await fetch(endpoint, {
        cache: 'no-store',
        headers: requestHeaders,
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error);
      setState(body);
      setError('');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không tải được trạng thái.');
    }
  }, [endpoint, requestHeaders]);
  useEffect(() => {
    void load();
  }, [load]);
  useEffect(() => {
    if (!state?.pending) return;
    const timer = setInterval(() => void load(), 5000);
    return () => clearInterval(timer);
  }, [state?.pending, load]);
  const target: DatabaseProvider =
      state?.primary === 'nas' ? 'supabase' : 'nas',
    phrase = state ? `CHUYEN ${target.toUpperCase()} ${state.epoch}` : '';
  const recoveryPoint =
    state?.verifiedBackup ||
    (state?.drill?.backupId === state?.backup?.id ? state?.backup : null);
  const busy = pending || !!state?.pending || !!state?.blocked;
  async function run(action: DatabaseOperation, provider: DatabaseProvider) {
    if (!state) return;
    setPending(true);
    setError('');
    try {
      const r = await fetch(endpoint, {
        method: 'POST',
        headers: { ...requestHeaders, 'content-type': 'application/json' },
        body: JSON.stringify({
          action,
          provider,
          epoch: state.epoch,
          ...(['switch', 'recover'].includes(action) ? { confirmation } : {}),
          ...(action === 'recover'
            ? { acknowledgeDataLoss: lossAccepted }
            : {}),
          ...(['drill', 'preflight-recovery', 'recover'].includes(action)
            ? {
                backupId:
                  action === 'drill' ? state.backup?.id : recoveryPoint?.id,
              }
            : {}),
        }),
      });
      const body = await r.json();
      if (!r.ok) throw new Error(body.error);
      setConfirmation('');
      await load();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Không gửi được yêu cầu.');
    } finally {
      setPending(false);
    }
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <AdminWorkspaceHeading>Database và phục hồi</AdminWorkspaceHeading>
        <AdminButton
          density="compact"
          disabled={pending}
          onClick={() => void load()}
        >
          Tải lại
        </AdminButton>
      </div>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      {!state && !error && (
        <p role="status" className="text-sm text-slate-500">
          Đang tải trạng thái…
        </p>
      )}
      {state && (
        <>
          <section className="space-y-3 border-b border-slate-100 pb-6">
            <h3 className="text-sm font-bold text-slate-950">
              Database đang sử dụng
            </h3>
            <p className="text-sm text-slate-950">{names[state.primary]}</p>
            <p className="text-xs text-slate-500">
              Chỉ một database nhận ghi tại một thời điểm.
            </p>
            {state.pending && (
              <p role="status" className="text-sm text-blue-600">
                Đang thực hiện: {actions[state.pending.action]}. Khi chuyển đổi,
                hệ thống có thể tạm dừng truy cập.
              </p>
            )}
            {state.blocked && (
              <p role="alert" className="text-sm text-red-700">
                Thao tác bị gián đoạn. Cần người vận hành kiểm tra trước khi
                tiếp tục; hệ thống không tự đổi database.
              </p>
            )}
          </section>
          <section className="space-y-3">
            <h3 className="text-sm font-bold text-slate-950">
              Backup ngoài NAS
            </h3>
            {state.backup ? (
              <>
                <p className="text-sm text-slate-700">
                  Nguồn {names[state.backup.provider]} · bắt đầu{' '}
                  {date(state.backup.beganAt)}
                </p>
                <p className="text-xs text-slate-500">
                  Tuổi backup:{' '}
                  {Math.max(
                    0,
                    Math.ceil(
                      (Date.now() - Date.parse(state.backup.beganAt)) / 60000,
                    ),
                  )}{' '}
                  phút.
                </p>
                <p className="text-xs text-slate-500">
                  Đã tải lên Supabase Storage và tải xuống kiểm tra mã
                  hóa/checksum. Backup theo chu kỳ có thể thiếu dữ liệu phát
                  sinh sau thời điểm chụp.
                </p>
              </>
            ) : (
              <p className="text-sm text-slate-500">
                Chưa có backup ngoài NAS được xác minh.
              </p>
            )}
            <div className="flex flex-wrap gap-2">
              <AdminButton
                variant="primary"
                disabled={busy}
                onClick={() => void run('backup', state.primary)}
              >
                Sao lưu ngay
              </AdminButton>
              <AdminButton
                disabled={busy || !state.backup}
                onClick={() =>
                  void run('drill', state.backup?.provider || state.primary)
                }
              >
                Phục hồi thử
              </AdminButton>
            </div>
            {state.drill && (
              <p className="text-xs text-slate-500">
                Kiểm tra archive và phục hồi kỹ thuật:{' '}
                {date(state.drill.verifiedAt)}. Kiểm thử nghiệp vụ là điều kiện
                riêng trước chuyển đổi.
              </p>
            )}
          </section>
          <section className="space-y-3 border-t border-slate-100 pt-6">
            <h3 className="text-sm font-bold text-slate-950">
              Chuyển sang {names[target]}
            </h3>
            <p className="text-sm text-slate-600">
              Tạm dừng ghi, sao lưu dữ liệu mới nhất, phục hồi và đối soát trước
              khi mở lại. Không chuyển bằng cách dùng bản dữ liệu cũ.
            </p>
            <AdminButton
              disabled={busy}
              onClick={() => void run('preflight', target)}
            >
              Kiểm tra điều kiện
            </AdminButton>
            {state.preflight && (
              <ul className="space-y-2 text-sm">
                {state.preflight.checks.map((c) => (
                  <li
                    key={c.name}
                    className="flex flex-wrap justify-between gap-2"
                  >
                    <span>{checkNames[c.name] || c.name}</span>
                    <span className={c.ok ? 'text-blue-600' : 'text-red-700'}>
                      {c.ok ? 'Đạt' : 'Cần hoàn tất'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {state.preflight?.ready &&
              state.preflight.mode !== 'recovery' &&
              state.preflight.provider === target && (
                <div className="space-y-3">
                  <label className="block text-xs text-slate-600">
                    Nhập {phrase} để xác nhận tạm dừng và chuyển đổi
                    <input
                      value={confirmation}
                      onChange={(e) => setConfirmation(e.target.value)}
                      autoComplete="off"
                      className="mt-2 block min-h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                    />
                  </label>
                  <AdminButton
                    variant="primary"
                    disabled={busy || confirmation !== phrase}
                    onClick={() => void run('switch', target)}
                  >
                    Chuyển sang {names[target]}
                  </AdminButton>
                </div>
              )}
          </section>
          {state.primary === 'nas' && recoveryPoint?.provider === 'nas' && (
            <details className="space-y-3 border-t border-slate-100 pt-6">
              <AdminDisclosureSummary className="cursor-pointer text-sm font-semibold text-slate-700">
                Phục hồi khi database NAS ngừng hoạt động
              </AdminDisclosureSummary>
              <p className="text-sm text-slate-600">
                Dùng backup bắt đầu {date(recoveryPoint.beganAt)}. Dữ liệu phát
                sinh sau mốc này có thể bị thiếu. NAS cũ phải được cô lập trước
                khi Supabase nhận ghi.
              </p>
              <AdminButton
                disabled={busy || state.drill?.backupId !== recoveryPoint.id}
                onClick={() => void run('preflight-recovery', 'supabase')}
              >
                Kiểm tra phục hồi khẩn cấp
              </AdminButton>
              {state.preflight?.mode === 'recovery' &&
                state.preflight.backupId === recoveryPoint.id &&
                state.preflight.ready && (
                  <div className="space-y-3">
                    <label className="flex gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={lossAccepted}
                        onChange={(e) => setLossAccepted(e.target.checked)}
                      />
                      Tôi chấp nhận phục hồi về thời điểm backup trên và khoảng
                      dữ liệu có thể thiếu.
                    </label>
                    <label className="block text-xs text-slate-600">
                      Nhập PHUC HOI SUPABASE {state.epoch}
                      <input
                        value={confirmation}
                        onChange={(e) => setConfirmation(e.target.value)}
                        autoComplete="off"
                        className="mt-2 block min-h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
                      />
                    </label>
                    <AdminButton
                      variant="primary"
                      disabled={
                        busy ||
                        !lossAccepted ||
                        confirmation !== `PHUC HOI SUPABASE ${state.epoch}`
                      }
                      onClick={() => void run('recover', 'supabase')}
                    >
                      Phục hồi Supabase từ backup đã chọn
                    </AdminButton>
                  </div>
                )}
            </details>
          )}
          <section className="space-y-3 border-t border-slate-100 pt-6">
            <h3 className="text-sm font-bold text-slate-950">
              Lịch sử vận hành
            </h3>
            {!state.history.length ? (
              <p className="text-sm text-slate-500">Chưa có thao tác.</p>
            ) : (
              <ul data-admin-rows className="divide-y divide-slate-100">
                {state.history.map((j) => (
                  <li
                    key={j.id}
                    className="flex flex-wrap justify-between gap-2 py-3 text-sm"
                  >
                    <span>
                      {actions[j.action]} · {names[j.provider]}
                      <span className="mt-1 block text-xs text-slate-500">
                        {date(j.startedAt)}
                      </span>
                    </span>
                    <span
                      className={
                        j.status === 'succeeded'
                          ? 'text-blue-600'
                          : 'text-red-700'
                      }
                    >
                      {j.status === 'succeeded'
                        ? 'Hoàn tất'
                        : j.status === 'interrupted'
                          ? 'Bị gián đoạn'
                          : 'Không thành công'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
          {operatorUrl && (
            <a
              href={operatorUrl}
              className="inline-flex text-sm font-semibold text-violet-700"
            >
              Mở giao diện phục hồi độc lập
            </a>
          )}
          <p className="text-xs text-slate-500">
            Khi database hoặc toàn bộ NAS ngừng hoạt động, dùng kênh phục hồi
            độc lập của người vận hành. Backup database không bao gồm ảnh/file
            trên kho media.
          </p>
        </>
      )}
    </div>
  );
}
