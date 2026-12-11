import { redirect } from "next/navigation";
import { getVendorCurrentUser } from "@/server/auth/getVendorCurrentUser";
import VendorLoginForm from "@/domains/service/ui/vendor-portal/VendorLoginForm";
export const dynamic = "force-dynamic";
export const metadata = { title: "Đăng nhập · Kỹ thuật đối tác" };
export default async function VendorLoginPage() {
  if (await getVendorCurrentUser()) redirect("/vendor/technical");
  return <VendorLoginForm />;
}
