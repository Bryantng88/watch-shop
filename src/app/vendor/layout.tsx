import { AdminButtonProvider } from "@/domains/shared/ui/admin-design-contract/AdminButton";
/** Login is public; the technical child layout owns the account gate. */
export default function VendorLayout({ children }: { children: React.ReactNode }) {
  return <AdminButtonProvider>{children}</AdminButtonProvider>;
}
