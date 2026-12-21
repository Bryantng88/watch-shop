import {AuthSessionKeeper} from "@/domains/shared/ui/navigation/AuthSessionKeeper";
import { AdminButtonProvider } from "@/domains/shared/ui/admin-design-contract/AdminButton";
import { getVendorCurrentUser } from "@/server/auth/getVendorCurrentUser";
import Link from "next/link";
export default async function VendorLayout({ children }: { children: React.ReactNode }) {
  const user = await getVendorCurrentUser();
  return <AdminButtonProvider>{user&&<AuthSessionKeeper vendor/>}{user && <nav aria-label="Cổng đối tác" className="flex flex-wrap gap-4 bg-slate-50 px-6 py-3 text-sm text-blue-700">
    {user.technical && <Link href="/vendor/technical">Kỹ thuật</Link>}
    {user.reconciliation && <Link href="/vendor/reconciliation">Đối chiếu công nợ</Link>}
    <Link href="/vendor/profile">Hồ sơ</Link>
  </nav>}{children}</AdminButtonProvider>;
}
