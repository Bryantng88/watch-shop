import { ADMIN_UI_FOUNDATION } from '../../src/domains/shared/ui/admin-design-contract/admin-ui.foundation';
import React, { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import DatabaseRecoveryPanel from '../../src/domains/system/ui/DatabaseRecoveryPanel';
import {
  AdminButton,
  AdminButtonProvider,
} from '../../src/domains/shared/ui/admin-design-contract/AdminButton';
function Portal() {
  const [value, setValue] = useState(''),
    [key, setKey] = useState('');
  const headers = useMemo(() => ({ 'x-recovery-operator-key': key }), [key]);
  return (
    <AdminButtonProvider>
      <main
        style={{
          fontFamily: ADMIN_UI_FOUNDATION.fontFamily,
          color: ADMIN_UI_FOUNDATION.colors.text,
        }}
        className="mx-auto max-w-5xl space-y-6 p-5 font-sans"
      >
        <header className="space-y-2 border-b border-slate-100 pb-5">
          <h1 className="text-xl font-bold text-slate-950">
            Phục hồi database
          </h1>
          <p className="text-sm text-slate-600">
            Kênh riêng của người vận hành; hoạt động khi database nghiệp vụ
            không truy cập được.
          </p>
        </header>
        {!key ? (
          <form
            className="max-w-md space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              if (value.length >= 32) {
                setKey(value);
                setValue('');
              }
            }}
          >
            <label className="block text-xs text-slate-600">
              Mã phục hồi độc lập
              <input
                type="password"
                autoComplete="off"
                minLength={32}
                required
                value={value}
                onChange={(e) => setValue(e.target.value)}
                className="mt-2 block min-h-10 w-full rounded-lg border border-slate-200 px-3 text-sm"
              />
            </label>
            <AdminButton type="submit" variant="primary">
              Mở bảng điều khiển
            </AdminButton>
            <p className="text-xs text-slate-500">
              Dùng mã đã được giữ ngoài NAS. Mã không được lưu trong trình
              duyệt.
            </p>
          </form>
        ) : (
          <>
            <div className="flex justify-end">
              <AdminButton density="compact" onClick={() => setKey('')}>
                Đóng phiên phục hồi
              </AdminButton>
            </div>
            <DatabaseRecoveryPanel
              key={key}
              endpoint="/recovery/database/control"
              requestHeaders={headers}
            />
          </>
        )}
      </main>
    </AdminButtonProvider>
  );
}
createRoot(document.getElementById('root')!).render(<Portal />);
